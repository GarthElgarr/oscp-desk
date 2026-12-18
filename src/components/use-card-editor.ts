import { useState } from "react";
import {
  isCardEdited,
  mergeCard,
  type CardField,
  type CardOverride,
  type CardText,
} from "@/lib/card-edits";

export function useCardEditor(
  factory: CardText,
  override: CardOverride | undefined,
  onSave: (draft: CardText) => void,
  onReset: () => void,
) {
  const view = mergeCard(factory, override);
  const edited = isCardEdited(override);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(factory);

  function begin() {
    setDraft(view);
    setEditing(true);
  }

  function cancel() {
    setEditing(false);
  }

  function save() {
    onSave(draft);
    setEditing(false);
  }

  function reset() {
    onReset();
    setDraft(factory);
    setEditing(false);
  }

  function setField(field: CardField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  return { view, edited, editing, draft, begin, cancel, save, reset, setField, setEditing };
}
