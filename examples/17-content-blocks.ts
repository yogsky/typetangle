// The page editor supports more than YouTube now, so an embed block has an `embed` object with its provider.
// Saved drafts, the "Add video" button and the link preview still use `embedUrl`.

interface TextBlock {
  type: "paragraph" | "heading" | "quote";
  text: string;
}
interface ImageBlock {
  type: "image";
  src: string;
  alt: string;
}
interface EmbedBlock {
  type: "embed";
  embed: { url: string; provider: "youtube" | "vimeo" | "spotify" };
}
type Block = TextBlock | ImageBlock | EmbedBlock;

/** What the editor saved before embeds had a provider. */
type DraftBlock = TextBlock | ImageBlock | { type: "embed"; embedUrl: string };

const page: Block[] = [];
function insertBlock(position: number, block: Block) {
  page.splice(position, 0, block);
}

export function restoreDraft(draft: DraftBlock[]) {
  draft.forEach((block, position) => insertBlock(position, block));
}

export function addVideo(url: string) {
  insertBlock(page.length, { type: "embed", embedUrl: url });
}

export const previewLink = (block: EmbedBlock) => new URL(block.embedUrl).hostname;
