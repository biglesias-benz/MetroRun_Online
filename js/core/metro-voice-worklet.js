/* Captura mono de baja tasa para el chat de voz. */
class MetroVoiceCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.mode = "off";
    this.port.onmessage = ({data}) => { this.mode = data; };
    this.chunk = new Int16Array(480);
    this.offset = 0;
    this.phase = 0;
    this.sum = 0;
    this.samples = 0;
    this.hangover = 0;
  }

  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input || this.mode === "off") {
      this.offset = this.phase = this.sum = this.samples = this.hangover = 0;
      return true;
    }
    for (const value of input) {
      this.sum += value;
      this.samples++;
      this.phase += 12000;
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      this.chunk[this.offset++] = Math.max(-32768,Math.min(32767,this.sum / this.samples * 32768));
      this.sum = this.samples = 0;
      if (this.offset !== this.chunk.length) continue;
      let power = 0;
      for (const sample of this.chunk) power += (sample / 32768)**2;
      if (power / this.chunk.length > .000035) this.hangover = 5;
      if (this.mode === "always" || this.hangover > 0) {
        const audio = this.chunk.buffer;
        this.port.postMessage(audio,[audio]);
        this.chunk = new Int16Array(480);
      }
      this.hangover = Math.max(0,this.hangover-1);
      this.offset = 0;
    }
    return true;
  }
}
registerProcessor("metro-voice",MetroVoiceCapture);
