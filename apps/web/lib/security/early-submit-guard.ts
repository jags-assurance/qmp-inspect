/**
 * Stops a form being sent by the browser itself before the page's JavaScript has taken over.
 *
 * Most forms here submit through React (`onSubmit`) and carry no `action`. Pressing the button before React has
 * loaded makes the browser fall back to its default: a GET to the current page with every field, passwords
 * included, in the address, and so in server logs and browser history. A slow connection makes that likely.
 *
 * The check runs on `window`, after React's own listener on `document`: a submit React handled is already
 * `defaultPrevented`. Whatever is left with no `action` is cancelled, unless the form says `method="get"`
 * (filters and search boxes that mean to put their fields in the address).
 */
export const EARLY_SUBMIT_GUARD = `window.addEventListener("submit",function(e){var f=e.target;if(e.defaultPrevented||!f||!f.getAttribute)return;var b=e.submitter;if(f.hasAttribute("action")||(b&&b.hasAttribute("formaction")))return;if((f.getAttribute("method")||"").toLowerCase()==="get")return;e.preventDefault()});`;
