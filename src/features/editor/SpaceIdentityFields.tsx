"use client";

import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { Block } from "@/types/editor";

const schema = z.object({ name: z.string().trim().min(1, "Name is required") });

export default function SpaceIdentityFields({ block, validateCode, update }: {
  block: Block;
  validateCode: (code: string) => string | null;
  update: (fn: (block: Block) => Block) => void;
}) {
  const errorId = useId();
  const [draft, setDraft] = useState<{ original: string; value: string }>();
  const code = draft?.original === block.spaceCode ? draft.value : block.spaceCode;
  const codeError = validateCode(code);
  const { register, formState: { errors } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema), mode: "onChange", values: { name: block.name },
  });
  const name = register("name", { onChange: event => update(item => ({ ...item, name: event.target.value })) });

  return <>
    <label className="field-label">Space ID
      <input value={code} aria-label="Space ID" aria-invalid={Boolean(codeError)} aria-describedby={codeError ? errorId : undefined}
        className={codeError ? "invalid" : ""}
        onChange={event => setDraft({ original: block.spaceCode, value: event.target.value })}
        onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
        onBlur={() => {
          if (codeError) return;
          update(item => ({ ...item, spaceCode: code.trim() }));
          setDraft(undefined);
        }}/>
      {codeError && <small id={errorId} className="error">{codeError}</small>}
    </label>
    <label className="field-label">Space name<input {...name}/>{errors.name && <small className="error">{errors.name.message}</small>}</label>
  </>;
}
