import "dotenv/config"
import * as sdk from "microsoft-cognitiveservices-speech-sdk"
import { spawn } from "node:child_process"

const {
  SPEECH_ENDPOINT,
  SPEECH_KEY,
  SPEECH_LANGUAGE,
  MIC_DEVICE
} = process.env

if (!SPEECH_ENDPOINT || !SPEECH_KEY) {
  console.error("Faltan definir parámetros de Foundry AI")
  process.exit(1)
}

const speechConfig = sdk.SpeechTranslationConfig.fromEndpoint(
  new URL(SPEECH_ENDPOINT),
  SPEECH_KEY
)

speechConfig.speechRecognitionLanguage = SPEECH_LANGUAGE || "es-PE"

speechConfig.addTargetLanguage("en")

const formato = sdk.AudioStreamFormat.getWaveFormatPCM(
  16000, 16, 1
)

const pushStream = sdk.AudioInputStream.createPushStream(formato)

const audioConfig = sdk.AudioConfig.fromStreamInput(pushStream)

const recognizer = new sdk.TranslationRecognizer(
  speechConfig,
  audioConfig
)

const ffmpeg = spawn("ffmpeg", [
  "-f", "pulse",
  "-i", MIC_DEVICE || "default",
  "-ar", "16000",
  "-ac", "1",
  "-f", "s16le",
  "pipe:1"
])

ffmpeg.stdout.on("data", (data) => {
  pushStream.write(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  )
})

ffmpeg.on("error", (error) => {
  console.error("Error del micrófono:", error.message)
  finalizar()
})

ffmpeg.stderr.on("data", (data) => {
  // Consumir la salida de FFmpeg
})

recognizer.recognized = (_sender, e) => {

  if (e.result.reason === sdk.ResultReason.TranslatedSpeech) {

    console.log("ESPAÑOL:", e.result.text)

    console.log("INGLÉS:", e.result.translations.get("en"))

    console.log("----------------------------------------")

  }

}

recognizer.canceled = (_sender, e) => {

  if (e.reason === sdk.CancellationReason.Error) {
    console.error("Error:", e.errorDetails)
  }

  finalizar()

}

recognizer.sessionStopped = () => {
  finalizar()
}

let finalizado = false

function finalizar() {

  if (finalizado) {
    return
  }

  finalizado = true

  ffmpeg.kill()
  pushStream.close()

  recognizer.stopContinuousRecognitionAsync(() => {
    recognizer.close()
    audioConfig.close()
    console.log("Reconocimiento finalizado")
  }, (error) => {
    console.error(error)
    recognizer.close()
    audioConfig.close()
  })

}

process.on("SIGINT", finalizar)

recognizer.startContinuousRecognitionAsync(() => {

  console.log("Micrófono iniciado. Puedes comenzar a hablar...")
  console.log("Presiona Ctrl + C para finalizar")
  console.log("----------------------------------------")

}, (error) => {

  console.error(error)
  finalizar()

})