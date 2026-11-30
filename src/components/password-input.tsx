"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type InputHTMLAttributes } from "react";

/**
 * A password box with a button that shows or hides what was typed. Hidden by
 * default; without JavaScript it stays a normal password field. The button's
 * name deliberately avoids the word "password" so the field's own label stays
 * the only thing called "Password".
 */
export function PasswordInput({ className = "", ...input }: InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input
        {...input}
        type={shown ? "text" : "password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={`${className} pr-12`}
      />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-pressed={shown}
        aria-controls={input.id}
        title={shown ? "Hide what you typed" : "Show what you typed"}
        data-testid="toggle-password"
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-gray-500 transition-colors hover:text-gray-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        {shown ? <EyeOff className="size-[1.1rem]" aria-hidden /> : <Eye className="size-[1.1rem]" aria-hidden />}
        <span className="sr-only">Show characters</span>
      </button>
    </div>
  );
}
