import "dotenv/config"
import * as sdk from "microsoft-cognitiveservices-speech-sdk"
import readline from "node:readline/promises"
import { spawn } from "node:child_process"

const { SPEECH_ENDPOINT, SPEECH_KEY, PA_LANGUAGE, MIC_DEVICE } = process.env

if (!SPEECH_ENDPOINT || !SPEECH_KEY){
    console.error("Es necesario el endpoint y la clave, verifique .env")
    process.exit(1)
}

if (!MIC_DEVICE){
    console.error("Debe definir el input para el generador de ondas (micrófono)")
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
  "grape",
]

const speechConfig = sdk.SpeechConfig.fromEndpoint(
  new URL(SPEECH_ENDPOINT), SPEECH_KEY
)

speechConfig.speechRecognitionLanguage = PA_LANGUAGE || "en-US"

function evaluarPalabra(palabra){
  return new Promise((resolve, reject)=>{

    const pushStream =sdk.AudioInputStream.createPushStream(
      sdk.AudioStreamFormat.getWaveFormatPCM(16000, 16, 1)
    )

    const audioConfig = sdk.AudioConfig.fromStreamInput(pushStream)
    const recognizer  = new sdk.SpeechRecognizer(speechConfig, audioConfig)


    //El ultimo parametro del constructor detecta omisiones , insercciones y errores
    const pronConfig = new sdk.PronunciationAssessmentConfig(
      palabra,
      sdk.PronunciationAssessmentGradingSystem.HundredMark,
      sdk.PronunciationAssessmentGranularity.Phoneme,
      true
    )
    //El modelo trabajara en base a la pronunciacion (leer , ni generar)
    pronConfig.applyTo(recognizer)

    const ffmpeg = spawn(
      "ffmpeg",
      [ 
        "-loglevel" , "error",
        "-f", "dshow",
        "-i", `audio=${MIC_DEVICE}`,
        "-ar", "16000",
        "-ac", "1",
        "-f", "s16le",
        "pipe:1"
      ],
      { stdio: ["ignore","pipe","pipe"]}
    )

    let terminado = false
    const cerrar = () =>{
      if(terminado) return
      terminado = true
      ffmpeg.kill()
      pushStream.close()
      recognizer.close()
    }

    //Eventos de FFmpeg
    ffmpeg.on("error", (error) =>{
      cerrar()
      reject(
        error.code === 'ENOENT' ? new Error('No se encontro FFmpeg') : error
      )
    })

    ffmpeg.stderr.on("data", (error) => { console.error(error)})

    ffmpeg.stdout.once("data", () => { console.log("Habla ahora... ")})

    ffmpeg.stdout.on("data", (data) => {
  pushStream.write(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  )
})

    recognizer.recognizeOnceAsync(
      (result) => {
        let salida

        if(result.reason === sdk.ResultReason.RecognizedSpeech){
          const pa = sdk.PronunciationAssessmentResult.fromResult(result)
          const palabraDetalle = pa.detailResult.Words[0]

          salida = {
            ok: true,
            reconocido: result.text,
            pronunciacion: pa.pronunciationScore,
            precision: pa.accuracyScore,
            fluidez: pa.fluencyScore,
            completitud: pa.completenessScore,
            tipoError: palabraDetalle?.PronunciationAssessment?.ErrorType ?? "None",
            fonemas: (palabraDetalle?.Phonemes ?? []).map((p) => ({
              fonema:p.Phoneme,
              puntaje:p.PronunciationAssessment?.accuracyScore
            }))
          } ///Fin objeto salida
        }//Fin de la validacion sdk.ResultReason.
        else if(result.reason === sdk.ResultReason.NoMatch){
          salida = { ok:false , motivo: "No se detecto la voz" }
        }
        else{
          const detalle= sdk.CancellationDetails.fromResult(result)
          salida = { ok: false, motivo:detalle.errorDetails || "Reconocimiento cancelado"}
        }

        cerrar()
        resolve(salida)
      },
      (error)=>{
        cerrar()
        reject(new Error(String(error)))
      }//Fin (result)
    )//recognizeOnceAsync

  })

}

function nivel(puntaje){
  if(puntaje >= 80) return "Excelente"
  if(puntaje >= 60) return "Aceptable"
  return "Necesita práctica"
}

//r representa el objeto salida construido en la funcion "evaluarPalabra"
function mostrarResultado(palabra, r){
  if(!r.ok){
    console.log(r.motivo)
    return
  }

  console.log(`Reconocio: ${r.reconocido}`)
  console.log(`Pronunciación: ${r.pronunciacion}`)
  console.log(`Precisión: ${r.precision}`)
  console.log(`Fluidez: ${r.fluidez}`)
  console.log(`Completitud: ${r.completitud}`)

  if (r.tipoError !== 'None') {console.log(`Tipo de error: ${r.tipoError}`)}

  if(r.fonemas.length > 0){

  }
}

async function main() {
  const rl = readline.createInterface({ input: process.stdin, output:process.stdout})
  const resultados = []

  console.log(`Evaluación de pronunciación Inglés`)
  console.log(`Total de palabra: ${FRUTAS.length}`)

  //mOSTRAMOS UNA FRUTA a la vez y ejecutamos todo el algoritmo
  for (const palabra of FRUTAS){
    console.log(`\nPalabra: ${palabra}`)
    const respuesta = (await rl.question("[Enter] para grabar, [s] para saltar, [q] para salir" ))
      .trim()
      .toLowerCase()

    if(respuesta === "q") break
    if(respuesta === "s") continue

    //Evaluacion
    try{
      const r = await evaluarPalabra(palabra)
      mostrarResultado(palabra , r)
      if(r.ok) resultados.push({ palabra, ...r})
    }catch(e){
      console.error(e)
    }
  }

  rl.close()

  if(resultados.length > 0){
    console.log("\n*** RESUMEN ***")
    console.table(
      resultados.map((r)=> ({
        palabra: r.palabra,
        pronunciacion:r.pronunciacion,
        precision: r.precision,
        nivel: nivel(r.pronunciacion)
      }))
    )
  }
}

main()