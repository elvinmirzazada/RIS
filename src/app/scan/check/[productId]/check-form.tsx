"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CHECK_GROUP_LABELS, CONDITION_CHECK, FLAW_TYPES, FLAWS_CHECK, NO_FLAWS, type CheckDef, type CheckGroup } from "@/lib/checklist";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { CheckboxRow, ChoiceChip } from "@/components/ui/choice";
import { cn } from "@/components/ui/cn";
import { Field, Input, Textarea } from "@/components/ui/field";
import { saveCheck, type CheckState } from "./actions";
import { ANSWER_PREFIX } from "./field-names";

const GROUP_ORDER: CheckGroup[] = ["style", "size", "label", "parts", "condition"];

export function CheckForm({ productId, checks }: { productId: string; checks: CheckDef[] }) {
  const [state, action, pending] = useActionState<CheckState, FormData>(saveCheck, null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flaws, setFlaws] = useState<string[]>([]);
  const [orderNumber, setOrderNumber] = useState("");
  const [note, setNote] = useState("");
  const alertRef = useRef<HTMLParagraphElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state || state.ok) return;
    alertRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    // React resets the form after an action; put the chosen options back on screen.
    const form = formRef.current;
    if (!form) return;
    form.querySelectorAll<HTMLInputElement>("input[type=radio]").forEach((el) => {
      el.checked = answers[el.name.slice(ANSWER_PREFIX.length)] === el.value;
    });
    form.querySelectorAll<HTMLInputElement>("input[name=flaw]").forEach((el) => {
      el.checked = flaws.includes(el.value);
    });
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  // A mark belongs to the submit that raised it; it goes as soon as the question has an answer.
  const missing = new Set((state && !state.ok ? state.missing : []).filter((name) => name === FLAWS_CHECK ? flaws.length === 0 : !answers[name]));
  const answered = checks.filter((c) => answers[c.name]).length;
  const showFlaws = !!answers[CONDITION_CHECK] && answers[CONDITION_CHECK] !== NO_FLAWS;

  function setAnswer(name: string, value: string) {
    setAnswers((prev) => ({ ...prev, [name]: value }));
    if (name === CONDITION_CHECK && value === NO_FLAWS) setFlaws([]);
  }

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4 pb-2">
      <input type="hidden" name="productId" value={productId} />
      {GROUP_ORDER.map((group) => {
        const groupChecks = checks.filter((c) => c.group === group);
        if (groupChecks.length === 0) return null;
        return (
          <Card key={group}>
            <CardTitle>{CHECK_GROUP_LABELS[group]}</CardTitle>
            <div className="flex flex-col divide-y divide-line">
              {groupChecks.map((c) => {
                const isMissing = missing.has(c.name);
                const short = c.options.length <= 2;
                return (
                  <div key={c.name} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0">
                    <div
                      role="group"
                      aria-labelledby={`label-${c.name}`}
                      className={cn(
                        "flex flex-col gap-3 rounded-control",
                        short ? "sm:flex-row sm:items-center sm:justify-between" : "",
                        isMissing && "border-2 border-danger p-2",
                      )}
                    >
                      <span id={`label-${c.name}`} className="text-base font-medium sm:flex-1">{c.label}</span>
                      {isMissing && <p className="w-full text-sm font-medium text-danger-ink">Answer needed</p>}
                      <div className={cn("flex flex-wrap gap-2", short && "[&>label]:min-w-24 [&>label]:flex-1 sm:[&>label]:flex-none [&>label>span]:w-full")}>
                        {c.options.map((o) => (
                          <ChoiceChip
                            key={o.value}
                            name={`${ANSWER_PREFIX}${c.name}`}
                            value={o.value}
                            checked={answers[c.name] === o.value}
                            onChange={() => setAnswer(c.name, o.value)}
                          >
                            {o.label}
                          </ChoiceChip>
                        ))}
                      </div>
                    </div>
                    {c.name === CONDITION_CHECK && showFlaws && (
                      <fieldset className={cn("flex flex-col gap-2 rounded-control", missing.has(FLAWS_CHECK) && "border-2 border-danger p-2")}>
                        <legend className="mb-1 text-base font-medium">Which flaws?</legend>
                        {missing.has(FLAWS_CHECK) && <p className="text-sm font-medium text-danger-ink">Choose at least one</p>}
                        <div className="grid grid-cols-1 gap-x-4 min-[420px]:grid-cols-2">
                          {FLAW_TYPES.map((f) => (
                            <CheckboxRow
                              key={f.value}
                              name="flaw"
                              value={f.value}
                              checked={flaws.includes(f.value)}
                              onChange={(e) =>
                                setFlaws((prev) => (e.target.checked ? [...prev, f.value] : prev.filter((x) => x !== f.value)))
                              }
                            >
                              {f.label}
                            </CheckboxRow>
                          ))}
                        </div>
                      </fieldset>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        );
      })}

      <Card>
        <CardTitle>Optional</CardTitle>
        <div className="flex flex-col gap-4">
          <Field label="Order number" htmlFor="orderNumber">
            <Input id="orderNumber" name="orderNumber" maxLength={100} value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} size="lg" />
          </Field>
          <Field label="Note" htmlFor="note">
            <Textarea id="note" name="note" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </Card>

      <div className="sticky bottom-0 z-20 -mx-4 flex flex-col gap-2 border-t border-line bg-surface px-4 py-3 md:bottom-4 md:mx-0 md:rounded-card md:border md:shadow-raised">
        {state && !state.ok && (
          <p ref={alertRef} role="alert" className="text-base font-medium text-danger-ink">
            {state.error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="w-full text-sm text-muted sm:w-auto">{answered} of {checks.length} answered</span>
          <ButtonLink href="/scan" variant="quiet" className="sm:ml-auto">Cancel</ButtonLink>
          <Button type="submit" size="lg" pending={pending} pendingLabel="Saving..." className="max-sm:flex-1 sm:min-w-40">
            Save and continue
          </Button>
        </div>
      </div>
    </form>
  );
}
