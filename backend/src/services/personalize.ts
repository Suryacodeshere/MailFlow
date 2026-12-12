export class MergeError extends Error {}

const entities: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
};

// Compile only once per batch. Substitutions are text, never markup or another token.
function compile(source: string, html: boolean) {
  const parts: {literal: string; field: string}[] = [];
  let offset = 0;
  let insideTag = false;
  for (const match of source.matchAll(/{{\s*([a-zA-Z][\w]{0,63})\s*}}/g)) {
    const literal = source.slice(offset, match.index);
    if (literal.includes('{{') || literal.includes('}}')) throw new MergeError('Check the spelling and formatting of your merge fields.');
    if (html) {
      const start = literal.lastIndexOf('<');
      const end = literal.lastIndexOf('>');
      if (start !== end) insideTag = start > end;
      if (insideTag) throw new MergeError('Use merge fields in message text only, outside links and tags.');
    }
    if (parts.length >= 100) throw new MergeError('Limit each message to 100 merge fields.');
    parts.push({literal, field: match[1].toLowerCase()});
    offset = match.index + match[0].length;
  }
  const tail = source.slice(offset);
  if (tail.includes('{{') || tail.includes('}}')) throw new MergeError('Use fields such as {{first_name}} with no formatting inside the braces.');
  return (email: string, fields: Record<string, unknown>) => {
    let result = '';
    for (const {literal, field} of parts) {
      const value = field === 'email' ? email : Object.hasOwn(fields, field) ? fields[field] : undefined;
      if (typeof value !== 'string' || !value.trim()) throw new MergeError('Missing {{' + field + '}} for ' + email + '. Check your CSV or remove this field.');
      if (value.length > 1000) throw new MergeError('Field ' + field + ' exceeds 1,000 characters for ' + email + '.');
      result += literal + (html ? value.replace(/[&<>"']/g, char => entities[char]) : value);
    }
    return result + tail;
  };
}

export function makeRenderer(subject: string, body: string, variables: unknown = {}) {
  if (!variables || typeof variables !== 'object' || Array.isArray(variables)) throw new MergeError('Invalid recipient data.');
  const title = compile(subject, false);
  const content = compile(body, true);
  return (email: string) => {
    const row = (variables as Record<string, Record<string, unknown>>)[email] ?? {};
    const rendered = title(email, row);
    if (!rendered.trim() || rendered.length > 500 || /[\r\n\0]/.test(rendered)) {
      throw new MergeError('Use a single-line subject of up to 500 characters for ' + email + '.');
    }
    return {subject: rendered, body: content(email, row)};
  };
}
