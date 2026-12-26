// Copie les questionnaires (source : src/features/health360) pour le serveur, qui vérifie que tout est répondu.
// --check : échoue si la copie n'est plus à jour.
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'

const FILE = 'backend/diagnostic-questions.mjs'
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
try {
  const { PACKS } = await server.ssrLoadModule('/src/features/health360/packs.ts')
  const out = {}
  for (const [key, pack] of Object.entries(PACKS)) {
    // Les questions « contenu à valider » n'ont pas encore de texte : elles ne sont pas posées.
    const questions = pack.questions.filter((q) => !q.pending)
    const used = new Set(questions.map((q) => Number(q.id[0])))
    out[key] = {
      volets: pack.volets.filter((v) => used.has(v.id)).map(({ id, title }) => ({ id, title })),
      questions: questions.map((q) => ({ id: q.id, volet: Number(q.id[0]), title: q.title, question: q.question, relance: q.relance, levels: [...q.levels], type: q.type, weight: q.weight ?? q.enjeu ?? 1 })),
    }
  }
  const content = `// Fichier généré par scripts/generate-diagnostic-questions.mjs : ne pas modifier à la main.\nexport const QUESTIONNAIRES = ${JSON.stringify(out, null, 1)}\n`
  if (process.argv.includes('--check')) {
    if (readFileSync(FILE, 'utf8') !== content) throw new Error('questionnaires serveur périmés : npm run diagnostic:questions')
    console.log('OK questionnaires serveur à jour')
  } else { writeFileSync(FILE, content); console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.questions.length}`).join(', ')) }
} finally { await server.close() }
