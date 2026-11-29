import { redirect } from "next/navigation";

// The chat now lives on the home page, below the book.
export default function ChatPage() {
  redirect("/#chat");
}
