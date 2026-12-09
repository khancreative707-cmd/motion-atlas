// React: <Pressable className="mtp-btn mtp-primary" scale={0.96}>Continue</Pressable>
// Works with style.css (wrap in <div className="ma-tactile-press">).
import { useState } from "react";

export function Pressable({ as: Tag = "button", scale = 0.96, spring = "var(--ma-spring-bouncy)", style, children, ...rest }) {
  const [pressed, setPressed] = useState(false);
  const isKey = (e) => e.key === " " || e.key === "Enter";
  return (
    <Tag
      data-press=""
      data-pressed={pressed ? "" : undefined}
      style={{ "--mtp-scale": scale, "--mtp-spring": spring, ...style }}
      onPointerDown={(e) => e.button <= 0 && setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onKeyDown={(e) => isKey(e) && !e.repeat && setPressed(true)}
      onKeyUp={(e) => isKey(e) && setPressed(false)}
      onBlur={() => setPressed(false)}
      {...rest}
    >
      {children}
    </Tag>
  );
}
