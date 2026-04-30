import { InputHTMLAttributes } from "react";
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`px-3 py-2 border border-zinc-300 rounded w-full ${props.className ?? ""}`}
    />
  );
}
