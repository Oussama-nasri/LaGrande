// The suggestion box, where players write to the person who makes the game.
import { useEffect, useRef, useState } from "react";
import { play } from "../audio/sound";
import { MAX_CHARS, canSubmit, draft, enoughToday, sendFeedback, write } from "../game/feedback";
import { feedbackWords } from "../i18n/feedback";
import { Letter } from "./icons";
import { Modal } from "./modals";

type Step = "write" | "sending" | "failed" | "thanks" | "enough";

export function FeedbackModal({ onClose }: { onClose: () => void }) {
  const words = feedbackWords();
  const [text, setText] = useState(draft);
  const [step, setStep] = useState<Step>(() => (enoughToday() ? "enough" : "write"));
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    // On a phone the keyboard would hide the question before it is read.
    if (matchMedia("(pointer: fine)").matches) field.current?.focus();
  }, []);
  const send = async () => {
    play("click");
    setStep("sending");
    setStep((await sendFeedback()) ? "thanks" : "failed");
  };
  const left = MAX_CHARS - text.length;
  return (
    <Modal title={words.title} onClose={onClose}>
      {step === "thanks" || step === "enough" ? (
        <div className="feedback-done" role="status">
          <Letter size={6} className={step === "thanks" ? "letter sent" : "letter"} />
          <p>{words[step]}</p>
        </div>
      ) : (
        <form className="feedback" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <label className="field">
            <span className="label">{words.ask}</span>
            <textarea
              ref={field}
              value={text}
              rows={5}
              maxLength={MAX_CHARS}
              // An empty field follows the page, so the example does too.
              dir={text ? "auto" : undefined}
              placeholder={words.example}
              readOnly={step === "sending"}
              onChange={(e) => {
                write(e.target.value);
                setText(e.target.value);
                if (step === "failed") setStep("write");
              }}
            />
          </label>
          {left <= 200 && <p className="feedback-left" dir="ltr">{text.length} / {MAX_CHARS}</p>}
          <p className="muted small">{words.privacy}</p>
          {step === "failed" && <p className="feedback-failed" role="alert">{words.failed}</p>}
          <button type="submit" className="btn primary" disabled={step === "sending" || !canSubmit()}>
            {step === "sending" ? words.sending : words.send}
          </button>
        </form>
      )}
    </Modal>
  );
}
