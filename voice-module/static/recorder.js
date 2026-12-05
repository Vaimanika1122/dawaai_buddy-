class VoiceRecorder {
    async start(onInterrupted) {
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                channelCount: 1,
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true
            }
        });
        const session = {stream, chunks: []};
        this.session = session;
        const interrupt = () => {
            if (this.session !== session) return;
            const error = new Error("Recording was interrupted. Try the microphone again or use the text check-in.");
            this.cancel();
            if (session.reject) session.reject(error);
            else onInterrupted(error);
        };
        try {
            const recorder = new MediaRecorder(stream);
            session.recorder = recorder;
            session.interrupt = interrupt;
            for (const track of stream.getTracks()) {
                track.addEventListener("ended", interrupt);
                if (track.readyState === "ended") throw new Error("The microphone disconnected. Try again or use the text check-in.");
            }
            recorder.ondataavailable = ({data}) => {
                if (data.size) session.chunks.push(data);
            };
            recorder.onerror = interrupt;
            recorder.onstop = interrupt;
            recorder.start();
        } catch (error) {
            this.cancel();
            throw error;
        }
    }

    cancel() {
        const session = this.session;
        if (!session) return;
        this.session = null;
        clearTimeout(session.timer);
        const recorder = session.recorder;
        if (recorder) {
            recorder.ondataavailable = recorder.onerror = recorder.onstop = null;
            try {
                if (recorder.state !== "inactive") recorder.stop();
            } catch {
                // The stream can end between checking state and stopping.
            }
        }
        for (const track of session.stream.getTracks()) {
            track.removeEventListener("ended", session.interrupt);
            track.stop();
        }
    }

    async stop() {
        const session = this.session;
        if (session?.recorder?.state !== "recording") {
            this.cancel();
            throw new Error("The recording ended before it could be saved. Try again or use text.");
        }

        const blob = await new Promise((resolve, reject) => {
            session.reject = reject;
            session.timer = setTimeout(session.interrupt, 4000);
            session.recorder.onstop = () => {
                const recording = new Blob(session.chunks, {type: session.recorder.mimeType});
                this.cancel();
                resolve(recording);
            };
            try {
                session.recorder.stop();
            } catch (error) {
                this.cancel();
                reject(error);
            }
        });
        const wav = await this.convertToWav(blob);
        return this.toBase64(wav);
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
