import "dotenv/config"
import * as sdk from "microsoft-cognitiveservices-speech-sdk"
import fs from "node:fs"

const { SPEECH_ENDPOINT, SPEECH_KEY, PA_LANGUAGE } = process.env

const speechConfig = sdk.SpeechConfig.fromEndpoint(
  new URL(SPEECH_ENDPOINT), SPEECH_KEY
)

speechConfig.speechRecognitionLanguage = PA_LANGUAGE || "en-US"

const audioConfig = sdk.AudioConfig.fromWavFileInput(
  fs.readFileSync("prueba.wav")
)

const recognizer = new sdk.SpeechRecognizer(
  speechConfig, audioConfig
)

const pronConfig = new sdk.PronunciationAssessmentConfig(
  "banana",
  sdk.PronunciationAssessmentGradingSystem.HundredMark,
  sdk.PronunciationAssessmentGranularity.Phoneme,
  true
)

pronConfig.applyTo(recognizer)

recognizer.recognizeOnceAsync(
  (result) => {

    if (result.reason === sdk.ResultReason.RecognizedSpeech) {

      const pa = sdk.PronunciationAssessmentResult.fromResult(result)

      console.log("Reconoció:", result.text)
      console.log("Pronunciación:", pa.pronunciationScore)
      console.log("Precisión:", pa.accuracyScore)
      console.log("Fluidez:", pa.fluencyScore)
      console.log("Completitud:", pa.completenessScore)

    } else if (result.reason === sdk.ResultReason.NoMatch) {

      const detalle = sdk.NoMatchDetails.fromResult(result)
      console.log("Motivo:", sdk.NoMatchReason[detalle.reason])

    } else {

      const detalle = sdk.CancellationDetails.fromResult(result)
      console.log("Error:", detalle.errorDetails)
    }

    recognizer.close()
  },
  (error) => {
    console.error(error)
    recognizer.close()
  }
) 