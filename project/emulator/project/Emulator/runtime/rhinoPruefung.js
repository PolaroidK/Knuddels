const fs = require('fs');
const path = require('path');
const acorn = require('acorn');

function lineNumber(source, offset) {
    return source.slice(0, offset).split('\n').length;
}

function warning(rule, source, match, hint) {
    return { rule: rule, line: lineNumber(source, match.index), hint: hint };
}

const SYNTAX_RULES = [
    { rule: 'optional-chaining', pattern: /\?\./g, hint: 'Optional Chaining (?.) wird von Rhino 1.9.1 nicht unterstützt.' },
    { rule: 'nullish-coalescing', pattern: /\?\?(?![=])/g, hint: 'Nullish Coalescing (??) wird von Rhino 1.9.1 nicht unterstützt.' },
    { rule: 'async-await', pattern: /\b(?:async\s*(?:function|\(|[A-Za-z_$])|await\b)/g, hint: 'async/await wird von Rhino 1.9.1 nicht unterstützt.' },
    { rule: 'tagged-template', pattern: /\b[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*\s*`/g, hint: 'Tagged Template Literals werden von Rhino 1.9.1 nicht unterstützt.' },
    { rule: 'object-spread', pattern: /(?:\{|,)\s*\.\.\.\s*[A-Za-z_$]/g, hint: 'Object Spread wird von Rhino 1.9.1 nicht unterstützt.' },
    { rule: 'bigint', pattern: /\b(?:\d+n\b|BigInt\s*\()/g, hint: 'BigInt wird von Rhino 1.9.1 nicht unterstützt.' }
];

const ES_FEATURE_RULES = [
    { rule: 'object-entries', pattern: /\bObject\.(?:entries|values|fromEntries)\s*\(/g, hint: 'Object.entries/values/fromEntries sind in Rhino 1.9.1 nicht verfügbar.' },
    { rule: 'array-includes', pattern: /\.(?:includes|flat|flatMap)\s*\(/g, hint: 'Array.includes/flat/flatMap sind in Rhino 1.9.1 nicht verfügbar.' },
    { rule: 'string-padding', pattern: /\.(?:padStart|padEnd)\s*\(/g, hint: 'String.padStart/padEnd sind in Rhino 1.9.1 nicht verfügbar.' },
    { rule: 'promise', pattern: /\bPromise(?:\.|\s*\()/g, hint: 'Promise ist in Rhino 1.9.1 nicht verfügbar.' },
    { rule: 'symbol-proxy', pattern: /\b(?:Symbol|Proxy|Reflect)\b/g, hint: 'Symbol, Proxy und Reflect sind in Rhino 1.9.1 nicht vollständig verfügbar.' }
];

function findClassFieldWarnings(source) {
    const warnings = [];
    const lines = source.split('\n');
    let inClass = false;
    let depth = 0;
    lines.forEach(function(line, index) {
        if (/\bclass\s+[A-Za-z_$]/.test(line)) inClass = true;
        if (inClass && /^\s*(?:static\s+)?[A-Za-z_$][\w$]*\s*=\s*[^=>]/.test(line)) {
            warnings.push({ rule: 'class-field', line: index + 1, hint: 'Klassenfelder werden von Rhino 1.9.1 nicht unterstützt.' });
        }
        if (inClass) {
            depth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
            if (depth <= 0 && line.indexOf('}') >= 0) { inClass = false; depth = 0; }
        }
    });
    return warnings;
}

function scanSource(source) {
    const warnings = [];
    // Token positions preserve line numbers; literal contents and comments are never operators.
    const masked = source.split('');
    const hide = function(start, end) { for (let i = start; i < end; i++) { if (masked[i] !== '\n') masked[i] = ' '; } };
    try {
        const tokens = acorn.tokenizer(source, { ecmaVersion: 'latest', allowHashBang: true, onComment: function(block, text, start, end) { hide(start, end); } });
        while (true) {
            const token = tokens.getToken();
            if (token.type.label === 'eof') break;
            if (['string', 'regexp', 'template'].includes(token.type.label)) hide(token.start, token.end);
        }
    } catch (error) {
        warnings.push({ rule: 'tokenization', line: error.loc.line, hint: 'Quelltext konnte nicht vollständig tokenisiert werden: ' + error.message });
    }
    const code = masked.join('');
    SYNTAX_RULES.concat(ES_FEATURE_RULES).forEach(function(rule) {
        const pattern = new RegExp(rule.pattern.source, rule.pattern.flags);
        let match;
        while ((match = pattern.exec(code))) {
            warnings.push(warning(rule.rule, source, match, rule.hint));
            if (match[0].length === 0) pattern.lastIndex += 1;
        }
    });
    return warnings.concat(findClassFieldWarnings(code)).sort(function(a, b) { return a.line - b.line || a.rule.localeCompare(b.rule); });
}

function collectServerFiles(appDir) {
    const result = [];
    function visit(directory) {
        fs.readdirSync(directory, { withFileTypes: true }).forEach(function(entry) {
            if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'www') return;
            const filePath = path.join(directory, entry.name);
            if (entry.isDirectory()) return visit(filePath);
            if (entry.isFile() && entry.name.endsWith('.js')) result.push(filePath);
        });
    }
    if (fs.existsSync(appDir)) visit(appDir);
    return result.sort();
}

function pruefeRhinoKompatibilitaet(appDir) {
    return collectServerFiles(appDir).flatMap(function(filePath) {
        const source = fs.readFileSync(filePath, 'utf8');
        return scanSource(source).map(function(entry) {
            return Object.assign({ file: path.relative(appDir, filePath).replace(/\\/g, '/') }, entry);
        });
    });
}

module.exports = { scanSource, collectServerFiles, pruefeRhinoKompatibilitaet };
