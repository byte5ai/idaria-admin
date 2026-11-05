"use client";

import { useEffect, useRef, useState } from "react";

import { BlueprintPane } from "./blueprint-pane";
import { PersonaSection } from "./editor/persona-section";
import { PreviewChatPane } from "./preview-chat-pane";
import { SimpleConversation } from "./simple-conversation";

export function SimpleWorkspace({ pane }: { pane: "builder" | "preview" }) {
  const [personaOpen, setPersonaOpen] = useState(false);
  const personaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (personaOpen) {
      personaRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [personaOpen]);

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(340px,1fr)] items-start gap-20 max-lg:grid-cols-1">
        {pane === "builder" ? (
          <SimpleConversation />
        ) : (
          <PreviewChatPane compact />
        )}
        <BlueprintPane
          personaOpen={personaOpen}
          showingPreview={pane === "preview"}
          onCustomize={() => setPersonaOpen((current) => !current)}
        />
      </div>
      {personaOpen && (
        <div ref={personaRef}>
          <PersonaSection />
        </div>
      )}
    </>
  );
}
