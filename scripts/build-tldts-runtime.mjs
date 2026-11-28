
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// The code to be bundled into the extension/user-script (../vendor/tldts-runtime.js)
// $ node scripts/build-tldts-runtime.mjs
const entryPoint = `
    import { parse } from 'tldts-experimental';

    export function getRegistrableDomain(hostname) {
        const result = parse(hostname, {
            allowPrivateDomains: true,
        });

        if (
            !result.domain ||
            (!result.isIcann && !result.isPrivate)
        ) {
            return null;
        }

        return result.domain;
    }
`;


const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const outputDir = path.join(projectRoot, 'vendor');

const result = await build({
    stdin: {
        contents: entryPoint,
        resolveDir: projectRoot,
        sourcefile: 'tldts-runtime.js',
        loader: 'js',
    },

    bundle: true,
    write: false,
    platform: 'browser',
    format: 'iife',
    globalName: '__referrerTldtsRuntime',
    treeShaking: true,
    minify: true,
    legalComments: 'inline',
});

const bundleCode = result.outputFiles[0].text;

await mkdir(outputDir, { recursive: true });

await writeFile(
    path.join(outputDir, 'tldts-runtime.js'),
    `export default ${JSON.stringify(bundleCode)};\n`,
);

console.log(
    `Generated tldts-runtime (${bundleCode.length} characters).`,
);
