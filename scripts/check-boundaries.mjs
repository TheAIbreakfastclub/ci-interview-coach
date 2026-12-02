import { readFileSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const sourceRoot = fileURLToPath(new URL('../src/', import.meta.url));
const allowedLayers = {
  domain: [],
  harness: ['domain'],
  providers: ['domain', 'harness'],
  assessment: ['domain'],
  session: ['domain', 'harness', 'assessment'],
  ui: ['session'],
  app: ['domain', 'harness', 'providers', 'assessment', 'session', 'ui'],
};
const allowedPackages = {
  domain: ['zod'],
  ui: ['react', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
  app: ['react', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
};

function* sourceFiles(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Symlink in source tree: ${path}`);
    if (entry.isDirectory()) yield* sourceFiles(path);
    else if (/\.(?:[cm]?[jt]s|[jt]sx)$/.test(entry.name)) yield path;
  }
}

function importsFrom(source) {
  const imports = [];
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) imports.push(node.moduleSpecifier);
    } else if (ts.isExternalModuleReference(node)) {
      imports.push(node.expression);
    } else if (ts.isImportTypeNode(node)) {
      imports.push(ts.isLiteralTypeNode(node.argument) ? node.argument.literal : node.argument);
    } else if (ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      imports.push(node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return imports;
}

function permits(file, layer, specifier) {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
    return (allowedPackages[layer] ?? []).includes(specifier);
  }
  const target = relative(sourceRoot, resolve(dirname(file), specifier));
  const [targetLayer, ...targetPath] = target.split(sep);
  return !isAbsolute(target) && targetPath.length > 0 &&
    (targetLayer === layer || allowedLayers[layer].includes(targetLayer));
}

let failed = false;
for (const file of sourceFiles(sourceRoot)) {
  const label = relative(sourceRoot, file);
  const [layer, ...segments] = label.split(sep);
  if (!Object.hasOwn(allowedLayers, layer) || segments.length === 0) {
    console.error(`src/${label}: expected a declared architectural layer`);
    failed = true;
    continue;
  }
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  if (source.referencedFiles.length || source.typeReferenceDirectives.length) {
    console.error(`src/${label}: use module imports instead of reference directives`);
    failed = true;
  }
  for (const imported of importsFrom(source)) {
    if (!imported || !ts.isStringLiteralLike(imported) || !permits(file, layer, imported.text)) {
      console.error(`src/${label}: prohibited import ${imported?.getText(source) ?? '(missing specifier)'}`);
      failed = true;
    }
  }
}
process.exitCode = failed ? 1 : 0;
