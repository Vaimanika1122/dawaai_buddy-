class VoiceRecorder {
    constructor() {
        this.stream = null;
        this.recorder = null;
        this.chunks = [];
    }

    async start() {
        if (this.recorder?.state === "recording") {
            throw new Error("Already recording");
        }

        this.stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                channelCount: 1,
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true
            }
        });

        this.chunks = [];

        try {
            this.recorder = new MediaRecorder(this.stream);

            this.recorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    this.chunks.push(event.data);
                }
            };

            this.recorder.start();
        } catch (error) {
            this.stream.getTracks().forEach(track => track.stop());
            throw error;
        }
    }

    async stop() {
        if (!this.recorder ||
            this.recorder.state !== "recording") {
            throw new Error("No active recording");
        }

        return new Promise((resolve, reject) => {
            this.recorder.onstop = async () => {
                try {
                    const blob = new Blob(this.chunks, {
                        type: this.recorder.mimeType
                    });

                    const wav = await this.convertToWav(blob);
                    const base64 = await this.toBase64(wav);

                    resolve({
                        blob: wav,
                        base64: base64
                    });
                } catch (error) {
                    reject(error);
                } finally {
                    this.stream.getTracks().forEach(
                        track => track.stop()
                    );
                    this.chunks = [];
                }
            };

            this.recorder.stop();
        });
    }

    async convertToWav(blob) {
        const context = new AudioContext();

        try {
            const arrayBuffer = await blob.arrayBuffer();

            const decoded = await context.decodeAudioData(
                arrayBuffer
            );

            const sampleRate = 16000;

            const offline = new OfflineAudioContext(
                1,
                Math.max(1, Math.ceil(decoded.duration * sampleRate)),
                sampleRate
            );

            const source = offline.createBufferSource();

            source.buffer = decoded;
            source.connect(offline.destination);
            source.start(0);

            const rendered = await offline.startRendering();

            return this.encodeWav(
                rendered.getChannelData(0),
                sampleRate
            );
        } finally {
            await context.close();
        }
    }

    encodeWav(samples, sampleRate) {
        const buffer = new ArrayBuffer(
            44 + samples.length * 2
        );

        const view = new DataView(buffer);

        const writeString = (offset, value) => {
            for (let i = 0; i < value.length; i++) {
                view.setUint8(
                    offset + i,
                    value.charCodeAt(i)
                );
            }
        };

        writeString(0, "RIFF");
        view.setUint32(4, 36 + samples.length * 2, true);
        writeString(8, "WAVE");

        writeString(12, "fmt ");
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);

        writeString(36, "data");
        view.setUint32(40, samples.length * 2, true);

        for (let i = 0; i < samples.length; i++) {
            const sample = Math.max(
                -1,
                Math.min(1, samples[i])
            );

            view.setInt16(
                44 + i * 2,
                sample < 0
                    ? sample * 32768
                    : sample * 32767,
                true
            );
        }

        return new Blob([buffer], {
            type: "audio/wav"
        });
    }

    toBase64(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();

            reader.onloadend = () => {
                resolve(reader.result.split(",")[1]);
            };

            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    }
}

window.VoiceRecorder = VoiceRecorder;