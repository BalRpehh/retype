import hljs from "highlight.js/lib/common";
import dart from "highlight.js/lib/languages/dart";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import fsharp from "highlight.js/lib/languages/fsharp";
import powershell from "highlight.js/lib/languages/powershell";
import scala from "highlight.js/lib/languages/scala";

/**
 * The full highlight.js build bundles every grammar and is over 1 MB. The
 * common build already covers the languages developers type most often, so we
 * register only a handful of extra grammars that appear in VS Code workflows.
 * Unknown languages fall back to plain text in the arena renderer.
 */
hljs.registerLanguage("dart", dart);
hljs.registerLanguage("dockerfile", dockerfile);
hljs.registerLanguage("fsharp", fsharp);
hljs.registerLanguage("powershell", powershell);
hljs.registerLanguage("scala", scala);

export default hljs;
