function forwardIce(from, to, failed) {
  const queued = []
  const add = candidate => to.addIceCandidate(candidate).catch(failed)
  from.onicecandidate = ({ candidate }) => {
    if (!candidate) return
    if (to.remoteDescription) void add(candidate)
    else queued.push(candidate)
  }
  return async description => {
    await to.setRemoteDescription(description)
    await Promise.all(queued.splice(0).map(add))
  }
}

export function openLoopback(track, { onStream, onStatus }) {
  const sender = new RTCPeerConnection({ iceServers: [] })
  const receiver = new RTCPeerConnection({ iceServers: [] })
  let closed = false
  const videoSender = sender.addTrack(track, new MediaStream([track]))
  const timeout = setTimeout(() => {
    if (closed || receiver.connectionState === 'connected') return
    close()
    onStatus('failed')
  }, 12000)

  function failed() {
    if (!closed) onStatus('failed')
  }

  const answerAtSender = forwardIce(receiver, sender, failed)
  const offerAtReceiver = forwardIce(sender, receiver, failed)
  receiver.ontrack = event => {
    if (!closed) onStream(event.streams[0] ?? new MediaStream([event.track]))
  }
  receiver.onconnectionstatechange = () => {
    if (closed) return
    if (receiver.connectionState === 'connected') clearTimeout(timeout)
    onStatus(receiver.connectionState)
  }

  async function connect() {
    await sender.setLocalDescription(await sender.createOffer())
    await offerAtReceiver(sender.localDescription)
    await receiver.setLocalDescription(await receiver.createAnswer())
    await answerAtSender(receiver.localDescription)
  }

  function close() {
    if (closed) return
    closed = true
    clearTimeout(timeout)
    sender.close()
    receiver.close()
  }

  return {
    ready: connect().catch(error => { close(); throw error }),
    close,
  }
}
