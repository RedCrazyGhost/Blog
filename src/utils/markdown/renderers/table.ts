export const TableRenderer = {
  table(header: string, body: string) {
    return `<div class="table-responsive">
            <table class="table table-hover align-middle">
                <thead>${header}</thead>
                <tbody>${body}</tbody>
            </table>
        </div>`;
  },

  tablecell(content: string, flags: { header?: boolean }) {
    const tag = flags.header ? "th" : "td";
    return `<${tag} class="text-center">${content}</${tag}>`;
  },
};
