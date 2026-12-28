// Rebase only our document-root assets, not relative worker/module imports or external URLs.
export function rebase(text) {
  return text.replace(/(?<!roadmuse)\/(engine|fonts)\//g, '/roadmuse/$1/')
    .replace(/(["'`])\/favicon\.svg/g, '$1/roadmuse/favicon.svg');
}