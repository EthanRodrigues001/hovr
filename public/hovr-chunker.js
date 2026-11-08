// AudioWorklet for dictation: collects the 128-sample render quanta into 1600-sample (100 ms at 16 kHz) chunks.
// Kept as a plain file (not a blob) because the app is loaded from file:// where blob worklets are blocked.
class Chunker extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buf = new Float32Array(1600)
    this.n = 0
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.n++] = ch[i]
        if (this.n === 1600) {
          this.port.postMessage(this.buf.slice(0))
          this.n = 0
        }
      }
    }
    return true
  }
}
registerProcessor('hovr-chunker', Chunker)
