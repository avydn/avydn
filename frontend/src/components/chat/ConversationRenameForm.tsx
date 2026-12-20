"use client";

import { renameKeyAction } from "@/lib/chat/conversation-actions";

type ConversationRenameFormProps = {
  /** Accessible name of the title input. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
  className?: string;
  inputClassName?: string;
  actionsClassName?: string;
  saveClassName?: string;
  cancelClassName?: string;
};

/**
 * Inline rename editor shared by the chat sidebar and history (#209). It is a
 * plain form rendered next to the row controls, never inside the row's title
 * button, so the input and its buttons stay valid interactive elements.
 * Enter saves and Escape cancels via `renameKeyAction`.
 */
export function ConversationRenameForm({
  label,
  value,
  onChange,
  onSave,
  onCancel,
  className,
  inputClassName,
  actionsClassName,
  saveClassName,
  cancelClassName,
}: ConversationRenameFormProps) {
  return (
    <form
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          const action = renameKeyAction(event.key);
          if (action === "cancel") {
            event.preventDefault();
            onCancel();
          } else if (action === "save") {
            event.preventDefault();
            onSave();
          }
        }}
        maxLength={120}
        aria-label={label}
        autoFocus
        className={inputClassName}
      />
      <div className={actionsClassName}>
        <button type="submit" className={saveClassName}>
          ذخیره
        </button>
        <button type="button" className={cancelClassName} onClick={onCancel}>
          انصراف
        </button>
      </div>
    </form>
  );
}
