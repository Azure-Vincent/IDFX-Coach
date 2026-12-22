// Fails if a book, extracted text or progress file reached the packaged app.
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import * as asar from '@electron/asar'
const root = process.argv[2] ?? 'release/win-unpacked'
const files = readdirSync(root, { recursive: true }).map(String).filter(f => statSync(join(root, f)).isFile())
const inside = files.filter(f => f.endsWith('.asar')).flatMap(f => asar.listPackage(join(root, f)))
const bad = [...files, ...inside].filter(f => /\.(pdf|db|sqlite)$|extracted\.txt$/i.test(f))
if (bad.length) { console.error('Not allowed in the installer:\n' + bad.join('\n')); process.exit(1) }
for (const need of ['config', 'content']) if (!files.some(f => f.startsWith(join('resources', need)))) { console.error(`Missing resources/${need}`); process.exit(1) }
console.log(`Package is clean: ${files.length} files, ${inside.length} inside the app archive`)
