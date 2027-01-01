import { KVKK_SECTIONS, type KvkkBlock } from "../domain/kvkk-notice";

function BlockView({ block }: { block: KvkkBlock }) {
  if (block.kind === "p") return <p className="text-muted-foreground">{block.text}</p>;
  const List = block.kind === "ol" ? "ol" : "ul";
  return (
    <List className={block.kind === "ol" ? "flex list-decimal flex-col gap-1 pl-5 text-muted-foreground" : "flex list-disc flex-col gap-1 pl-5 text-muted-foreground"}>
      {block.items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </List>
  );
}

/** The notice's sections: shared by the login dialog and the `/kvkk` page (no client code of its own). */
export function KvkkNoticeBody({ headingLevel = "h3" }: { headingLevel?: "h2" | "h3" }) {
  const Heading = headingLevel;
  return (
    <>
      {KVKK_SECTIONS.map((section) => (
        <section key={section.title} className="flex flex-col gap-1.5">
          <Heading className="font-semibold">{section.title}</Heading>
          {section.blocks.map((block, index) => (
            <BlockView key={index} block={block} />
          ))}
        </section>
      ))}
    </>
  );
}
