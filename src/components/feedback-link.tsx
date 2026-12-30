import { MessageCircle } from "lucide-react";

const FEEDBACK_MESSAGE = "Hi, I'm testing Setlogo Early Access and I have some feedback: ";
const FEEDBACK_URL = `https://wa.me/27713704395?text=${encodeURIComponent(FEEDBACK_MESSAGE)}`;

/** Opens a WhatsApp message to Setlogo. It carries no family details; the tester writes them. */
export function FeedbackLink({ className, onClick }: { className: string; onClick?: () => void }) {
  return (
    <a
      href={FEEDBACK_URL}
      target="_blank"
      rel="noreferrer"
      onClick={onClick}
      aria-label="Send Early Access feedback on WhatsApp (opens in a new tab)"
      className={className}
    >
      <MessageCircle className="size-[18px] shrink-0" aria-hidden="true" />
      <span className="min-w-0">Send Early Access feedback</span>
    </a>
  );
}
