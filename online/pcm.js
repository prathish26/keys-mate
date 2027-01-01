// Passes the microphone sound to the chord engine, about ten times a second.
registerProcessor('pcm',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(4096);this.n=0}process(i){const x=i[0];if(x.length)for(let k=0;k<128;k++){let s=0;for(const c of x)s+=c[k];this.b[this.n++]=s/x.length;if(this.n===4096){this.port.postMessage(this.b);this.n=0}}return true}});
