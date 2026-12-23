'use strict';
// Freeze every seat's choice at spawn. If a guest disconnects, the AI takes
// over that same robot until the next match, when the seat resets to Classic.
function matchModels(link = null) {
  return [selectedRobot(), ...[1, 2, 3].map(i => link?.modelFor(i) ?? "classic")];
}

// One WebRTC data channel per remote player. Signaling is a private exchange
// of an invite and a reply. No camera, microphone or account is needed.
function createLink({host, ice, onData = () => {}, onChange = () => {}}) {
  const peers = new Map();
  const iceServers = [{urls: "stun:stun.l.google.com:19302"}];
  if (ice) iceServers.push(ice);
  let closed = false;
  const maximum = 65536;
  const badCode = "Incomplete or invalid code. Copy the entire code, including its prefix.";

  // Deflate so a code normally fits in a single chat message. Limit expanded
  // size too, since players paste these strings from another computer.
  async function transform(bytes, codec) {
    const reader = new Blob([bytes]).stream().pipeThrough(codec).getReader();
    const out = new Uint8Array(maximum);
    let n = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) return out.subarray(0, n);
      if (value.length + n > maximum) {
        await reader.cancel();
        throw new Error(badCode);
      }
      out.set(value, n);
      n += value.length;
    }
  }
  async function encode(peer) {
    const {type, sdp} = peer.pc.localDescription;
    if (!/^a=candidate:/m.test(sdp))
      throw new Error("No network route found. Check WebRTC access or add a TURN server.");
    const packed = typeof CompressionStream !== "undefined";
    // The reply carries the choice so the host knows it before spawning
    // robots, even if the guest's data channel is still opening.
    const payload = [peer.token, sdp];
    if (type === "answer") payload.push(selectedRobot());
    let data = new TextEncoder().encode(JSON.stringify(payload));
    if (packed) data = await transform(data, new CompressionStream("deflate"));
    const prefix = type === "offer" ? "OV1-I" : "OV1-R";
    return prefix + (packed ? "Z." : "P.") + btoa(String.fromCharCode(...data));
  }
  async function decode(code, type) {
    if (typeof code !== "string" || code.length > 100000) throw new Error(badCode);
    const s = code.replace(/\s/g, "");
    if (!/^OV1-[IR][ZP]\./.test(s)) throw new Error(badCode);
    if ((s[4] === "I") !== (type === "offer"))
      throw new Error(type === "offer" ? "Paste the host’s invite here." : "Paste the guest’s reply here.");
    if (s[5] === "Z" && typeof DecompressionStream === "undefined")
      throw new Error("Use a current browser to open this code.");
    try {
      let bytes = Uint8Array.from(atob(s.slice(7)), c => c.charCodeAt(0));
      if (s[5] === "Z") bytes = await transform(bytes, new DecompressionStream("deflate"));
      const [token, sdp, model] = JSON.parse(new TextDecoder().decode(bytes));
      if (!/^[a-f0-9]{24}$/.test(token) || typeof sdp !== "string" || sdp.length > maximum ||
          !/^v=0/.test(sdp) || !/^m=application /m.test(sdp) || /^m=(?!application )/m.test(sdp) ||
          !/^a=candidate:/m.test(sdp)) throw new Error();
      // Older OV1 replies have no model field. Never accept arbitrary CAD
      // names or parameters from a remote player.
      const known = ["classic", "tpsmo", "clawscade", "banshee", "dr4b-air", "dr4b-roller"];
      return {token, description: {type, sdp}, model: (typeof isSelectorModel==="function"?isSelectorModel(model):known.includes(model)) ? model : "classic"};
    } catch { throw new Error(badCode); }
  }
  function requireLive(p) {
    if (peers.get(p.slot) !== p) throw new Error("Connection canceled.");
  }
  function remove(p, status) {
    if (!p || peers.get(p.slot) !== p) return;
    peers.delete(p.slot);
    clearTimeout(p.timer);
    p.finish?.();
    p.channel?.close();
    p.pc.close();
    onChange(p.slot, status);
  }
  function drop(slot) { remove(peers.get(slot), "closed"); }
  function close() {
    closed = true;
    for (const p of [...peers.values()]) remove(p, "closed");
  }
  function create(slot, token) {
    if (closed) throw new Error("Reopen the room to connect.");
    if (typeof RTCPeerConnection === "undefined") throw new Error("This browser does not support WebRTC.");
    drop(slot);
    let pc;
    try { pc = new RTCPeerConnection({iceServers}); }
    catch { throw new Error("Could not start WebRTC. Check your browser and TURN settings."); }
    const p = {slot, token, pc};
    peers.set(slot, p);
    const failed = () => remove(p, "failed");
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") failed();
      if (pc.connectionState === "closed") remove(p, "closed");
    };
    function attach(ch) {
      if (p.channel || ch.label !== "override" || peers.get(slot) !== p) return ch.close();
      p.channel = ch;
      ch.onopen = () => {
        if (peers.get(slot) !== p || p.open) return;
        clearTimeout(p.timer);
        p.open = true;
        onChange(slot, "open");
      };
      ch.onclose = () => remove(p, "closed");
      ch.onerror = failed;
      ch.onmessage = ({data}) => {
        if (peers.get(slot) !== p || typeof data !== "string" || data.length > maximum) return;
        let obj;
        try { obj = JSON.parse(data); } catch { return; }
        if (obj && typeof obj === "object") onData(slot, obj);
      };
      if (ch.readyState === "open") ch.onopen();
    }
    pc.ondatachannel = e => attach(e.channel);
    if (host) attach(pc.createDataChannel("override", {ordered: true}));
    onChange(slot, "connecting");
    return p;
  }
  async function gather(p, invite) {
    const pc = p.pc;
    try {
      if (invite) await pc.setRemoteDescription(invite);
      await pc.setLocalDescription(host ? await pc.createOffer() : await pc.createAnswer());
      requireLive(p);
      if (pc.iceGatheringState !== "complete") await new Promise(resolve => {
        // Unreachable STUN servers can otherwise hold a usable LAN code for a long time.
        const timeout = setTimeout(finish, ice ? 8500 : 5000);
        function finish() {
          clearTimeout(timeout);
          pc.onicegatheringstatechange = null;
          p.finish = null;
          resolve();
        }
        p.finish = finish;
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === "complete") finish();
        };
      });
      requireLive(p);
      const code = await encode(p);
      requireLive(p);
      return code;
    } catch (err) {
      remove(p, "failed");
      throw err;
    }
  }
  async function offer(slot) {
    if (!host || ![1, 2, 3].includes(slot)) throw new Error("Select a guest slot.");
    const token = [...crypto.getRandomValues(new Uint8Array(12))]
      .map(x => x.toString(16).padStart(2, "0")).join("");
    return gather(create(slot, token));
  }
  async function answer(code) {
    if (host) throw new Error("Join as a guest to use an invite.");
    const {token, description} = await decode(code, "offer");
    return gather(create(0, token), description);
  }
  async function accept(code) {
    if (!host) throw new Error("Only the host can accept a reply.");
    const {token, description, model} = await decode(code, "answer");
    const p = [...peers.values()].find(peer => peer.token === token);
    if (!p) throw new Error("That reply is for another invite. Use the latest invite from this room.");
    if (p.model) throw new Error("This reply has already been accepted.");
    p.model = model;
    try { await p.pc.setRemoteDescription(description); }
    catch {
      delete p.model;
      throw new Error("Could not read the reply. Ask the guest for a new one.");
    }
    requireLive(p);
    if (!p.open) p.timer = setTimeout(() => remove(p, "failed"), 30000);
  }
  function send(slot, obj) {
    const channel = peers.get(slot)?.channel;
    if (channel?.readyState !== "open" || channel.bufferedAmount > 32768) return false;
    try {
      const data = JSON.stringify(obj);
      if (data.length > maximum) return false;
      channel.send(data);
      return true;
    } catch { return false; }
  }
  function broadcast(obj) {
    for (const slot of peers.keys()) send(slot, obj);
  }
  function modelFor(slot) { return peers.get(slot)?.model; }
  return {offer, answer, accept, send, broadcast, drop, close, modelFor};
}
