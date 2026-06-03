from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from faster_whisper import WhisperModel
import uvicorn
import tempfile
import os

app = FastAPI(title="IRIS STT Server")

# Allow CORS for the Electron app
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

print("Loading Whisper model (base.en) from D drive... this is optimized for ultra-fast English transcription.")
# Load the highly optimized English model using int8 quantization for speed
model = WhisperModel("base.en", device="auto", compute_type="int8", download_root="D:\\WhisperModels")
print("Model loaded successfully. Server is ready!")

@app.post("/v1/audio/transcriptions")
async def transcribe(file: UploadFile = File(...), model_name: str = Form("small")):
    try:
        # Save the uploaded file temporarily
        with tempfile.NamedTemporaryFile(delete=False, suffix=".webm") as temp_audio:
            temp_audio.write(await file.read())
            temp_audio_path = temp_audio.name

        # Transcribe using faster-whisper with strict VAD to prevent hallucinations on silence
        segments, info = model.transcribe(
            temp_audio_path, 
            beam_size=5,
            vad_filter=True,
            vad_parameters=dict(min_silence_duration_ms=500),
            condition_on_previous_text=False
        )
        text = " ".join([segment.text for segment in segments])
        
        # Cleanup
        os.remove(temp_audio_path)
        
        return {"text": text.strip()}
    except Exception as e:
        print(f"Error transcribing: {e}")
        return {"text": ""}

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)
