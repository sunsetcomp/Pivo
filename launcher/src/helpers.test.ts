import { describe, expect, it } from "vitest";
import { dedupRunners, esc, fmtBytes, hexRgba, mdLite, portInfo, runnerPathKey, sameRunnerPath } from "./helpers";

describe("helpers", () => {
  it("escapes HTML in user-visible strings", () => {
    expect(esc(`<img src="x" onerror='1'>&`)).toBe("&lt;img src=&quot;x&quot; onerror=&#39;1&#39;&gt;&amp;");
    expect(esc(null)).toBe("");
  });

  it("normalizes and deduplicates runner paths", () => {
    expect(runnerPathKey("C:\\Games\\Larp\\")).toBe("c:\\games\\larp");
    expect(runnerPathKey("C:\\Games\\Larp (2)")).toBe("c:\\games\\larp");
    expect(sameRunnerPath("C:\\Games\\Larp (2)", "C:\\Games\\Larp")).toBe(true);
    const list = [{ path: "C:\\Games\\Larp" }, { path: "C:\\Games\\Larp (2)" }, { path: "C:\\Games\\Vodka" }];
    expect(dedupRunners(list).map((r) => r.path)).toEqual(["C:\\Games\\Larp", "C:\\Games\\Vodka"]);
  });

  it("identifies known runner kinds and generic names", () => {
    expect(portInfo({ path: "D:\\Larp", name: "Larp" }).title).toBe("larpcity");
    expect(portInfo({ path: "D:\\CNF-Larp" }).title).toBe("CNF Larp");
    expect(portInfo({ path: "D:\\vodka-win64" }).title).toBe("Pivo");
    expect(portInfo({ path: "D:\\MyPort" }).title).toBe("MyPort");
  });

  it("formats bytes and colors", () => {
    expect(fmtBytes(1024 * 1024)).toBe("1 MB");
    expect(fmtBytes(1024 * 1024 * 1024)).toBe("1.00 GB");
    expect(hexRgba("#ff0000", 0.5)).toBe("rgba(255,0,0,0.5)");
    expect(hexRgba("bad", 0.2)).toBe("rgba(255,122,26,0.2)");
  });

  it("renders safe lightweight markdown for chat", () => {
    expect(mdLite("**hi** <script>")).toBe("<b>hi</b> &lt;script&gt;");
    expect(mdLite("`code`")).toContain('<code class="chat-inline">code</code>');
    expect(mdLite("```js\nx < 1\n```")).toContain('<pre class="chat-code">x &lt; 1</pre>');
  });
});
