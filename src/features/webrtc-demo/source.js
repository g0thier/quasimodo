export function createTestSource() {
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 540
  const context = canvas.getContext('2d')
  let frame

  function paint(time) {
    const { width, height } = canvas
    const gradient = context.createLinearGradient(0, 0, width, height)
    gradient.addColorStop(0, '#222a41')
    gradient.addColorStop(1, '#394459')
    context.fillStyle = gradient
    context.fillRect(0, 0, width, height)
    context.strokeStyle = '#616e83'
    context.lineWidth = 1
    for (let x = 0; x < width; x += 48) {
      context.beginPath()
      context.moveTo(x, 0)
      context.lineTo(x, height)
      context.stroke()
    }
    for (let y = 0; y < height; y += 48) {
      context.beginPath()
      context.moveTo(0, y)
      context.lineTo(width, y)
      context.stroke()
    }
    const x = 480 + Math.sin(time / 1800) * 105
    context.fillStyle = '#b5bdcb'
    context.beginPath()
    context.ellipse(x, 276, 106, 133, -0.08, 0, 2 * Math.PI)
    context.fill()
    context.fillStyle = '#725b87'
    context.fillRect(x - 66, 241, 132, 22)
    context.fillStyle = '#3e4d65'
    context.fillRect(x - 45, 306, 90, 13)
    context.font = '22px monospace'
    context.fillStyle = '#ebe8f7'
    context.fillText('SIGNAL DE TEST', 34, 48)
    frame = requestAnimationFrame(paint)
  }

  paint(performance.now())
  const stream = canvas.captureStream(30)
  return {
    stream,
    dispose() {
      cancelAnimationFrame(frame)
      for (const track of stream.getTracks()) track.stop()
    },
  }
}
