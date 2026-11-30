import "dotenv/config"
import express from "express"
import multer from "multer"
import * as sdk from "microsoft-cognitiveservices-speech-sdk"

const app = express()
const PORT = 3000

const { SPEECH_ENDPOINT, SPEECH_KEY, SPEECH_VOICE, SPEECH_LANGUAGE } = process.env

if (!SPEECH_ENDPOINT || !SPEECH_KEY) {
  console.error("Faltan definir parámetros de Foundry AI")
  process.exit(1)
}

app.use(express.json())
app.use(express.static("public"))

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1
  }
})

const speechConfig = sdk.SpeechConfig.fromEndpoint(
  new URL(SPEECH_ENDPOINT), SPEECH_KEY
)

speechConfig.speechSynthesisVoiceName =
  SPEECH_VOICE || "es-PE-CamilaNeural"

speechConfig.speechRecognitionLanguage =
  SPEECH_LANGUAGE || "es-PE"

speechConfig.speechSynthesisOutputFormat =
  sdk.SpeechSynthesisOutputFormat.Riff16Khz16BitMonoPcm

app.post("/api/generar", (req, res) => {

  const texto = req.body?.texto

  if (typeof texto !== "string" || !texto.trim() || texto.length > 2000) {
    return res.status(400).json({
      error: "Ingresa un texto de 1 a 2000 caracteres"
    })
  }

  const synthesizer = new sdk.SpeechSynthesizer(
    speechConfig, null
  )

  synthesizer.speakTextAsync(texto.trim(), (result) => {

    synthesizer.close()

    if (result.reason === sdk.ResultReason.SynthesizingAudioCompleted) {

      res.type("audio/wav").send(Buffer.from(result.audioData))

    } else {

      res.status(502).json({
        error: "No se pudo generar el audio"
      })

    }

  }, (error) => {

    console.error(error)
    synthesizer.close()

    res.status(502).json({
      error: "Error al generar el audio"
    })

  })
})

app.post("/api/transcribir", upload.single("audio"), (req, res) => {

  if (!req.file || !req.file.originalname.toLowerCase().endsWith(".wav")) {
    return res.status(400).json({
      error: "Selecciona un archivo WAV"
    })
  }

  const archivo = req.file.buffer

  if (
    archivo.length < 44 ||
    archivo.toString("ascii", 0, 4) !== "RIFF" ||
    archivo.toString("ascii", 8, 12) !== "WAVE"
  ) {
    return res.status(400).json({
      error: "El archivo WAV no es válido"
    })
  }

  let audioConfig

  try {

    audioConfig = sdk.AudioConfig.fromWavFileInput(archivo)

  } catch (error) {

    return res.status(400).json({
      error: "Formato WAV no compatible"
    })

  }

  const recognizer = new sdk.SpeechRecognizer(
    speechConfig, audioConfig
  )

  recognizer.recognizeOnceAsync((result) => {

    recognizer.close()
    audioConfig.close()

    if (result.reason === sdk.ResultReason.RecognizedSpeech) {

      res.json({
        texto: result.text
      })

    } else if (result.reason === sdk.ResultReason.Canceled) {

      res.status(502).json({
        error: "Azure canceló el reconocimiento"
      })

    } else {

      res.status(422).json({
        error: "No se pudo reconocer el audio"
      })

    }

  }, (error) => {

    console.error(error)
    recognizer.close()
    audioConfig.close()

    res.status(502).json({
      error: "Error al transcribir el audio"
    })

  })
})

app.use((error, req, res, next) => {

  if (error.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      error: "El archivo no debe superar los 10 MB"
    })
  }

  if (error instanceof multer.MulterError || error.status === 400) {
    return res.status(400).json({
      error: "Solicitud no válida"
    })
  }

  console.error(error)

  res.status(500).json({
    error: "Error al procesar la solicitud"
  })
})

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Servidor iniciado en http://localhost:${PORT}`)
})