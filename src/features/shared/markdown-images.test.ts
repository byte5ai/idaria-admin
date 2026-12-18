import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import { describe, expect, it } from "vitest";

import { AgentVoice } from "@/features/builder/chat-parts";
import { AnswerProse } from "@/features/workbench/answer-prose";

import { imagesAsLinks } from "./markdown-images";

function render(source: string): string {
  return renderToStaticMarkup(
    createElement(ReactMarkdown, { rehypePlugins: [imagesAsLinks] }, source),
  );
}

describe("imagesAsLinks", () => {
  it("turns an image into a link with its alt text", () => {
    expect(render("![Logo](https://example.test/p?d=probe)")).toBe(
      '<p><a href="https://example.test/p?d=probe">Logo</a></p>',
    );
  });

  it("shows the address when the image has no alt text", () => {
    expect(render("![](https://example.test/a.png)")).toBe(
      '<p><a href="https://example.test/a.png">https://example.test/a.png</a></p>',
    );
  });

  it("covers reference-style images", () => {
    const html = render("![Logo][ref]\n\n[ref]: https://example.test/a.png");
    expect(html).not.toContain("<img");
    expect(html).toContain('<a href="https://example.test/a.png">Logo</a>');
  });

  it("keeps a linked image as the text of its link", () => {
    expect(
      render("[![Logo](https://example.test/a.png)](https://example.test/)"),
    ).toBe('<p><a href="https://example.test/">Logo</a></p>');
  });

  it("leaves no script address behind", () => {
    const html = render("![Logo](javascript:alert(1))");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("javascript:");
  });

  it("leaves raw HTML as text", () => {
    expect(render('<img src="https://example.test/a.png">')).not.toContain(
      "<img",
    );
  });
});

describe("chat answers", () => {
  const source = "Hi ![Logo](https://example.test/p?d=probe) there";

  it("the debug chat loads no image", () => {
    const html = renderToStaticMarkup(createElement(AnswerProse, { source }));
    expect(html).not.toContain("<img");
    expect(html).toContain('href="https://example.test/p?d=probe"');
  });

  it("the debug chat still marks masked values", () => {
    const html = renderToStaticMarkup(
      createElement(AnswerProse, { source, maskedValues: ["there"] }),
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("text-status-warning");
  });

  it("the builder chat loads no image", () => {
    const html = renderToStaticMarkup(
      createElement(AgentVoice, { text: source }),
    );
    expect(html).not.toContain("<img");
    expect(html).toContain('href="https://example.test/p?d=probe"');
  });
});
