import "dotenv/config"
import * as sdk from "microsoft-cognitiveservices-speech-sdk"
import readline from "node:readline/promises"
import { spawn } from "node:child_process"

const { SPEECH_REGION, SPEECH_KEY, PA_LANGUAGE, MIC_DEVICE } = process.env

if (!SPEECH_REGION || !SPEECH_KEY) {
  console.error("Verifique la región y la clave en el .env")
  process.exit(1)
}

if (!MIC_DEVICE) {
  console.error("Debe definir el micrófono")
  process.exit(1)
}

const FRUTAS = [
  "apple",
  "banana",
  "strawberry",
  "pineapple",
  "watermelon",
  "cherry",
  "orange",
  "grape"
]

// Configuración de Azure
const speechConfig = sdk.SpeechConfig.fromSubscription(
  SPEECH_KEY, SPEECH_REGION
)

speechConfig.speechRecognitionLanguage = PA_LANGUAGE || "en-US"

speechConfig.setProperty(
  sdk.PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs,
  "10000"
)

function evaluarPalabra(palabra) {
  return new Promise((resolve, reject) => {

    const pushStream = sdk.AudioInputStream.createPushStream(
      sdk.AudioStreamFormat.getWaveFormatPCM(16000, 16, 1)
    )

    const audioConfig = sdk.AudioConfig.fromStreamInput(pushStream)

    const recognizer = new sdk.SpeechRecognizer(
      speechConfig, audioConfig
    )

    // Evaluación de pronunciación
    const pronConfig = new sdk.PronunciationAssessmentConfig(
      palabra,
      sdk.PronunciationAssessmentGradingSystem.HundredMark,
      sdk.PronunciationAssessmentGranularity.Phoneme,
      true
    )

    pronConfig.applyTo(recognizer)

    // Captura del micrófono en Linux
    const ffmpeg = spawn(
      "ffmpeg",
      [
        "-loglevel", "error",
        "-f", "pulse",
        "-i", MIC_DEVICE,
        "-ar", "16000",
        "-ac", "1",
        "-f", "s16le",
        "pipe:1"
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    )

    let terminado = false

    function cerrar() {
      if (terminado) return

      terminado = true
      ffmpeg.kill()
      pushStream.close()
      recognizer.close()
    }

    ffmpeg.on("error", (error) => {
      cerrar()
      reject(error)
    })

    ffmpeg.stderr.on("data", (error) => {
      if (!terminado) {
        console.error(error.toString())
      }
    })

    ffmpeg.on("close", () => {
      if (!terminado) {
        cerrar()
        reject(new Error("FFmpeg dejó de capturar audio"))
      }
    })

    ffmpeg.stdout.on("data", (data) => {
      if (!terminado) {
        pushStream.write(
          data.buffer.slice(
            data.byteOffset,
            data.byteOffset + data.byteLength
          )
        )
      }
    })

    recognizer.sessionStarted = () => {
      console.log("Habla ahora...")
    }

    recognizer.recognizeOnceAsync(
      (result) => {

        if (terminado) return

        try {

          let salida

          if (result.reason === sdk.ResultReason.RecognizedSpeech) {

            const pa = sdk.PronunciationAssessmentResult.fromResult(result)

            const palabraDetalle = pa.detailResult?.Words?.[0]

            salida = {
              ok: true,
              reconocido: result.text,
              pronunciacion: pa.pronunciationScore,
              precision: pa.accuracyScore,
              fluidez: pa.fluencyScore,
              completitud: pa.completenessScore,

              tipoError:
                palabraDetalle?.PronunciationAssessment?.ErrorType ?? "None",

              fonemas: (palabraDetalle?.Phonemes ?? []).map((p) => ({
                fonema: p.Phoneme,
                puntaje: p.PronunciationAssessment?.AccuracyScore
              }))
            }

          } else if (result.reason === sdk.ResultReason.NoMatch) {

            const detalle = sdk.NoMatchDetails.fromResult(result)

            console.log("Motivo:", sdk.NoMatchReason[detalle.reason])

            salida = {
              ok: false,
              motivo: "No se reconoció la palabra"
            }

          } else {

            const detalle = sdk.CancellationDetails.fromResult(result)

            salida = {
              ok: false,
              motivo: detalle.errorDetails || "Reconocimiento cancelado"
            }
          }

          cerrar()
          resolve(salida)

        } catch (error) {
          cerrar()
          reject(error)
        }
      },

      (error) => {
        cerrar()
        reject(new Error(String(error)))
      }
    )
  })
}

function nivel(puntaje) {
  if (puntaje >= 80) return "Excelente"
  if (puntaje >= 60) return "Aceptable"

  return "Necesita práctica"
}

function mostrarResultado(palabra, r) {

  if (!r.ok) {
    console.log(r.motivo)
    return
  }

  console.log(`\nPalabra esperada: ${palabra}`)
  console.log(`Reconoció: ${r.reconocido}`)
  console.log(`Pronunciación: ${r.pronunciacion}`)
  console.log(`Precisión: ${r.precision}`)
  console.log(`Fluidez: ${r.fluidez}`)
  console.log(`Completitud: ${r.completitud}`)
  console.log(`Nivel: ${nivel(r.pronunciacion)}`)

  if (r.tipoError !== "None") {
    console.log(`Tipo de error: ${r.tipoError}`)
  }

  if (r.fonemas.length > 0) {
    console.log("\nEvaluación de fonemas:")
    console.table(r.fonemas)
  }
}

async function main() {

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  })

  const resultados = []

  console.log("Evaluación de pronunciación Inglés")
  console.log("Región:", SPEECH_REGION)
  console.log("Idioma:", speechConfig.speechRecognitionLanguage)
  console.log(`Total de palabras: ${FRUTAS.length}`)

  for (const palabra of FRUTAS) {

    console.log(`\nPalabra: ${palabra}`)

    const respuesta = (
      await rl.question(
        "[Enter] para grabar, [s] para saltar, [q] para salir: "
      )
    ).trim().toLowerCase()

    if (respuesta === "q") break
    if (respuesta === "s") continue

    try {

      const r = await evaluarPalabra(palabra)

      mostrarResultado(palabra, r)

      if (r.ok) {
        resultados.push({ palabra, ...r })
      }

    } catch (error) {
      console.error(error.message)
      break
    }
  }

  rl.close()

  if (resultados.length > 0) {

    console.log("\n*** RESUMEN ***")

    console.table(
      resultados.map((r) => ({
        palabra: r.palabra,
        pronunciacion: r.pronunciacion,
        precision: r.precision,
        nivel: nivel(r.pronunciacion)
      }))
    )
  }
}

main()