#set document(title: "Two diagrams", date: none)
#set page(paper: "a4", margin: 2cm, numbering: "1", fill: rgb("#F9F6F0"))
#set text(font: "Liberation Sans", size: 10pt, fill: rgb("#38342E"))
#show raw: set text(font: "Liberation Mono", size: 9pt)
#set table(inset: 5pt, stroke: 0.5pt + rgb("#6B655C"))
#set line(stroke: 0.5pt + rgb("#6B655C"))
#set list(marker: ([•], [–]))
#show link: underline
#let saer-badge(label, tone) = box(inset: (x: 4.5pt), outset: (x: -1.5pt, y: 1pt), radius: 2pt, fill: tone, stroke: (paint: tone, thickness: 3pt), text(fill: rgb("#FAF8F2"), label))
#let saer-lead(lead) = block(sticky: true, below: 0.8em, lead)
#let saer-facts(facts) = layout(area => block(breakable: measure(facts, width: area.width).height > area.height, facts))
#show table: set text(size: 8pt)

#page(flipped: true)[
#grid(rows: (auto, 1fr), row-gutter: 1em,
heading(level: 1)[#"Taking an order"],
align(center + horizon)[
#image(bytes("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-8 12 1267.75 536\" width=\"1267.75\" height=\"536\"><title>Taking an order</title><rect x=\"-8\" y=\"12\" width=\"1267.75\" height=\"536\" fill=\"#F9F6F0\"></rect><style>.saer-diagram-element {
  font-family: \"Liberation Sans\";
}
.saer-diagram-shape {
  fill: #FAF8F2;
  stroke: #38342E;
  stroke-width: 2;
}
.saer-diagram-actor {
  fill: #EAE5DA;
}
.saer-diagram-process {
  fill: #E7E9E1;
}
.saer-diagram-store {
  fill: none;
  stroke-width: 2.5;
}
.saer-diagram-boundary-box,
.saer-diagram-boundary-curve {
  fill: none;
  stroke: #6B655C;
  stroke-width: 2;
  stroke-dasharray: 8 6;
}
.saer-diagram-note-frame {
  fill: none;
}
.saer-diagram-label {
  fill: #38342E;
  font-size: 10px;
  font-weight: 500;
  text-anchor: middle;
  dominant-baseline: central;
}
.saer-diagram-note {
  fill: #6B655C;
  font-size: 12px;
  text-anchor: start;
  dominant-baseline: central;
}
.saer-diagram-flow {
  fill: none;
}
.saer-diagram-flow-arrow {
  fill: #38342E;
  stroke: none;
}
.saer-diagram-flow-label {
  fill: #6B655C;
  font-size: 10px;
  text-anchor: middle;
  dominant-baseline: central;
}
.saer-diagram-flow-backing {
  fill: #F9F6F0;
  stroke: none;
}
.saer-diagram-out-of-scope .saer-diagram-shape {
  stroke: #6B655C;
  stroke-dasharray: 0 5;
  stroke-linecap: round;
}
.saer-diagram-out-of-scope .saer-diagram-flow-arrow {
  fill: #6B655C;
}
.saer-diagram-badge {
  stroke: #FAF8F2;
  stroke-width: 3;
}
.saer-diagram-badge-count {
  fill: #FAF8F2;
  stroke: none;
  font-weight: 600;
  text-anchor: middle;
  dominant-baseline: central;
}
.saer-diagram-badge-primary .saer-diagram-badge-count {
  font-size: 11px;
}
.saer-diagram-badge-secondary .saer-diagram-badge-count {
  font-size: 9px;
}
.saer-diagram-badge-mark {
  fill: #FAF8F2;
  stroke: none;
  font-size: 9px;
  font-weight: 700;
  text-anchor: middle;
  dominant-baseline: central;
}
.saer-diagram-badge-flag {
  stroke-linejoin: round;
}
.saer-diagram-tone-critical {
  fill: #C14339;
}
.saer-diagram-tone-high {
  fill: #A85E1D;
}
.saer-diagram-tone-medium {
  fill: #46788A;
}
.saer-diagram-tone-low {
  fill: #4B6B50;
}
.saer-diagram-tone-neutral {
  fill: #756E63;
}
.saer-diagram-tone-flag {
  fill: #38342E;
}

.saer-diagram-tone-low { fill: #4B6B50; stroke: #4B6B50; stroke-width: 3; }
.saer-diagram-tone-low + .saer-diagram-badge-count, .saer-diagram-tone-low + .saer-diagram-badge-count + .saer-diagram-badge-mark, .saer-diagram-tone-low + .saer-diagram-badge-mark { fill: #FAF8F2; }
.saer-diagram-tone-medium { fill: #46788A; stroke: #46788A; stroke-width: 3; }
.saer-diagram-tone-medium + .saer-diagram-badge-count, .saer-diagram-tone-medium + .saer-diagram-badge-count + .saer-diagram-badge-mark, .saer-diagram-tone-medium + .saer-diagram-badge-mark { fill: #FAF8F2; }
.saer-diagram-tone-high { fill: #A85E1D; stroke: #A85E1D; stroke-width: 3; }
.saer-diagram-tone-high + .saer-diagram-badge-count, .saer-diagram-tone-high + .saer-diagram-badge-count + .saer-diagram-badge-mark, .saer-diagram-tone-high + .saer-diagram-badge-mark { fill: #FAF8F2; }
.saer-diagram-tone-critical { fill: #C14339; stroke: #C14339; stroke-width: 3; }
.saer-diagram-tone-critical + .saer-diagram-badge-count, .saer-diagram-tone-critical + .saer-diagram-badge-count + .saer-diagram-badge-mark, .saer-diagram-tone-critical + .saer-diagram-badge-mark { fill: #FAF8F2; }
.saer-diagram-tone-neutral { fill: #756E63; stroke: #756E63; stroke-width: 3; }
.saer-diagram-tone-neutral + .saer-diagram-badge-count, .saer-diagram-tone-neutral + .saer-diagram-badge-count + .saer-diagram-badge-mark, .saer-diagram-tone-neutral + .saer-diagram-badge-mark { fill: #FAF8F2; }
.saer-diagram-tone-flag { fill: #38342E; stroke: #38342E; stroke-width: 3; }
.saer-diagram-tone-flag + .saer-diagram-badge-count, .saer-diagram-tone-flag + .saer-diagram-badge-count + .saer-diagram-badge-mark, .saer-diagram-tone-flag + .saer-diagram-badge-mark { fill: #FAF8F2; }</style><g transform=\"translate(300, 20)\"><g class=\"saer-diagram-element\"><rect class=\"saer-diagram-shape saer-diagram-boundary-box\" width=\"560\" height=\"520\"></rect><text class=\"saer-diagram-label\" x=\"280\" y=\"11\"><tspan x=\"280\" dy=\"0\">Shop network</tspan></text></g></g><g transform=\"translate(0, 220)\"><g class=\"saer-diagram-element\"><rect class=\"saer-diagram-shape saer-diagram-actor\" width=\"140\" height=\"80\"></rect><text class=\"saer-diagram-label\" x=\"70\" y=\"40\"><tspan x=\"70\" dy=\"0\">Shopper</tspan></text><g class=\"saer-diagram-badge\" transform=\"translate(140, 0)\"><g class=\"saer-diagram-badge-primary\"><circle class=\"saer-diagram-tone-high\" r=\"13\"></circle><text class=\"saer-diagram-badge-count\" y=\"-3\">1</text><text class=\"saer-diagram-badge-mark\" y=\"7.5\">H</text></g></g></g></g><g transform=\"translate(460, 200)\"><g class=\"saer-diagram-element\"><ellipse class=\"saer-diagram-shape saer-diagram-process\" cx=\"70\" cy=\"70\" rx=\"70\" ry=\"70\"></ellipse><text class=\"saer-diagram-label\" x=\"70\" y=\"70\"><tspan x=\"70\" dy=\"0\">Web shop</tspan></text></g></g><g transform=\"translate(680, 60)\"><g class=\"saer-diagram-element\"><line class=\"saer-diagram-shape saer-diagram-store\" x1=\"0\" y1=\"0\" x2=\"150\" y2=\"0\"></line><line class=\"saer-diagram-shape saer-diagram-store\" x1=\"0\" y1=\"80\" x2=\"150\" y2=\"80\"></line><text class=\"saer-diagram-label\" x=\"75\" y=\"40\"><tspan x=\"75\" dy=\"0\">Catalogue</tspan></text></g></g><g transform=\"translate(680, 420)\"><g class=\"saer-diagram-element\"><line class=\"saer-diagram-shape saer-diagram-store\" x1=\"0\" y1=\"0\" x2=\"150\" y2=\"0\"></line><line class=\"saer-diagram-shape saer-diagram-store\" x1=\"0\" y1=\"80\" x2=\"150\" y2=\"80\"></line><text class=\"saer-diagram-label\" x=\"75\" y=\"40\"><tspan x=\"75\" dy=\"0\">Order ledger</tspan></text><g class=\"saer-diagram-badge\" transform=\"translate(150, 0)\"><g class=\"saer-diagram-badge-flag\" transform=\"translate(0, 0)\"><path class=\"saer-diagram-tone-flag\" d=\"M 0 -11 L 11 11 L -11 11 Z\"></path><text class=\"saer-diagram-badge-mark\" y=\"4\">!</text></g></g></g></g><g transform=\"translate(1040, 200)\"><g class=\"saer-diagram-element saer-diagram-out-of-scope\"><ellipse class=\"saer-diagram-shape saer-diagram-process\" cx=\"70\" cy=\"70\" rx=\"70\" ry=\"70\"></ellipse><text class=\"saer-diagram-label\" x=\"70\" y=\"63.75\"><tspan x=\"70\" dy=\"0\">Payment</tspan><tspan x=\"70\" dy=\"12.5\">gateway</tspan></text></g></g><g transform=\"translate(0, 420)\"><g class=\"saer-diagram-element\"><text class=\"saer-diagram-note\" x=\"6\" y=\"13.5\"><tspan x=\"6\" dy=\"0\">Card numbers never reach the</tspan><tspan x=\"6\" dy=\"15\">shop.</tspan></text></g></g><g class=\"saer-diagram-element\"><path class=\"saer-diagram-shape saer-diagram-flow\" d=\"M 140 246.667 L 461.972 253.501\"></path><path class=\"saer-diagram-flow-arrow\" d=\"M 461.972 253.501 L 443.828 260.117 L 444.125 246.12 Z\"></path><rect class=\"saer-diagram-flow-backing\" x=\"302.789\" y=\"203.121\" width=\"109.5\" height=\"43\"></rect><g class=\"saer-diagram-badge\" transform=\"translate(319.789, 224.621)\"><g class=\"saer-diagram-badge-primary\"><circle class=\"saer-diagram-tone-high\" r=\"13\"></circle><text class=\"saer-diagram-badge-count\" y=\"-3\">1</text><text class=\"saer-diagram-badge-mark\" y=\"7.5\">H</text></g></g><text class=\"saer-diagram-flow-label\" x=\"372.539\" y=\"212.121\"><tspan x=\"372.539\" dy=\"0\">browse the</tspan><tspan x=\"372.539\" dy=\"12.5\">catalogue and</tspan><tspan x=\"372.539\" dy=\"12.5\">fill a basket</tspan></text></g><g class=\"saer-diagram-element\"><path class=\"saer-diagram-shape saer-diagram-flow\" d=\"M 461.972 286.499 L 140 273.333\"></path><path class=\"saer-diagram-flow-arrow\" d=\"M 140 273.333 L 158.271 267.075 L 157.699 281.063 Z\"></path><rect class=\"saer-diagram-flow-backing\" x=\"302.926\" y=\"273.858\" width=\"140\" height=\"18\"></rect><text class=\"saer-diagram-flow-label\" x=\"372.926\" y=\"282.858\"><tspan x=\"372.926\" dy=\"0\">return the rendered page</tspan></text></g><g class=\"saer-diagram-element\"><path class=\"saer-diagram-shape saer-diagram-flow\" d=\"M 595.479 245.251 L 680 100\"></path><path class=\"saer-diagram-flow-arrow\" d=\"M 680 100 L 676.997 119.078 L 664.897 112.037 Z\"></path><rect class=\"saer-diagram-flow-backing\" x=\"564.99\" y=\"163.626\" width=\"145.5\" height=\"18\"></rect><text class=\"saer-diagram-flow-label\" x=\"637.74\" y=\"172.626\"><tspan x=\"637.74\" dy=\"0\">read the product listings</tspan></text></g><g class=\"saer-diagram-element\"><path class=\"saer-diagram-shape saer-diagram-flow\" d=\"M 600 270 L 1041.972 253.501\"></path><path class=\"saer-diagram-flow-arrow\" d=\"M 1041.972 253.501 L 1024.246 261.167 L 1023.724 247.177 Z\"></path><rect class=\"saer-diagram-flow-backing\" x=\"751.497\" y=\"247.097\" width=\"107\" height=\"30.5\"></rect><text class=\"saer-diagram-flow-label\" x=\"804.997\" y=\"256.097\"><tspan x=\"804.997\" dy=\"0\">authorise the card</tspan><tspan x=\"804.997\" dy=\"12.5\">payment</tspan></text></g><g class=\"saer-diagram-element\"><path class=\"saer-diagram-shape saer-diagram-flow\" d=\"M 1041.972 286.499 L 595.479 294.749\"></path><path class=\"saer-diagram-flow-arrow\" d=\"M 595.479 294.749 L 613.347 287.417 L 613.605 301.415 Z\"></path><rect class=\"saer-diagram-flow-backing\" x=\"713.981\" y=\"282.215\" width=\"145.5\" height=\"18\"></rect><text class=\"saer-diagram-flow-label\" x=\"786.731\" y=\"291.215\"><tspan x=\"786.731\" dy=\"0\">confirm the authorisation</tspan></text></g><g class=\"saer-diagram-element\"><path class=\"saer-diagram-shape saer-diagram-flow\" d=\"M 530 340 L 530 460 L 680 460\"></path><path class=\"saer-diagram-flow-arrow\" d=\"M 680 460 L 662 467 L 662 453 Z\"></path><rect class=\"saer-diagram-flow-backing\" x=\"498.25\" y=\"445\" width=\"149.5\" height=\"30\"></rect><g class=\"saer-diagram-badge\" transform=\"translate(513.25, 460)\"><g class=\"saer-diagram-badge-flag\" transform=\"translate(0, 0)\"><path class=\"saer-diagram-tone-flag\" d=\"M 0 -11 L 11 11 L -11 11 Z\"></path><text class=\"saer-diagram-badge-mark\" y=\"4\">!</text></g></g><text class=\"saer-diagram-flow-label\" x=\"586\" y=\"460\"><tspan x=\"586\" dy=\"0\">record the paid order</tspan></text></g><g class=\"saer-diagram-element\"><path class=\"saer-diagram-shape saer-diagram-flow\" d=\"M 1240 480 L 1110 340\"></path><path class=\"saer-diagram-flow-arrow\" d=\"M 1110 340 L 1127.378 348.427 L 1117.119 357.953 Z\"></path><rect class=\"saer-diagram-flow-backing\" x=\"1098.25\" y=\"380.5\" width=\"153.5\" height=\"59\"></rect><g class=\"saer-diagram-badge\" transform=\"translate(1115.25, 397.5)\"><g class=\"saer-diagram-badge-primary\"><circle class=\"saer-diagram-tone-neutral\" r=\"13\"></circle><text class=\"saer-diagram-badge-count\" y=\"-3\">1</text><text class=\"saer-diagram-badge-mark\" y=\"7.5\">?</text></g><g class=\"saer-diagram-badge-flag\" transform=\"translate(0, 27)\"><path class=\"saer-diagram-tone-flag\" d=\"M 0 -11 L 11 11 L -11 11 Z\"></path><text class=\"saer-diagram-badge-mark\" y=\"4\">!</text></g></g><text class=\"saer-diagram-flow-label\" x=\"1190\" y=\"397.5\"><tspan x=\"1190\" dy=\"0\">card network callback</tspan></text></g></svg>
"), format: "svg", alt: "Taking an order", fit: "contain", width: 100%, height: 100%)
],
)
]

#page(flipped: true)[
#grid(rows: (auto, 1fr), row-gutter: 1em,
heading(level: 1)[#"Shipping an order"],
align(center + horizon)[
#image(bytes("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-10 39 931 589\" width=\"931\" height=\"589\"><title>Shipping an order</title><rect x=\"-10\" y=\"39\" width=\"931\" height=\"589\" fill=\"#F9F6F0\"></rect><style>.saer-diagram-element {
  font-family: \"Liberation Sans\";
}
.saer-diagram-shape {
  fill: #FAF8F2;
  stroke: #38342E;
  stroke-width: 2;
}
.saer-diagram-actor {
  fill: #EAE5DA;
}
.saer-diagram-process {
  fill: #E7E9E1;
}
.saer-diagram-store {
  fill: none;
  stroke-width: 2.5;
}
.saer-diagram-boundary-box,
.saer-diagram-boundary-curve {
  fill: none;
  stroke: #6B655C;
  stroke-width: 2;
  stroke-dasharray: 8 6;
}
.saer-diagram-note-frame {
  fill: none;
}
.saer-diagram-label {
  fill: #38342E;
  font-size: 10px;
  font-weight: 500;
  text-anchor: middle;
  dominant-baseline: central;
}
.saer-diagram-note {
  fill: #6B655C;
  font-size: 12px;
  text-anchor: start;
  dominant-baseline: central;
}
.saer-diagram-flow {
  fill: none;
}
.saer-diagram-flow-arrow {
  fill: #38342E;
  stroke: none;
}
.saer-diagram-flow-label {
  fill: #6B655C;
  font-size: 10px;
  text-anchor: middle;
  dominant-baseline: central;
}
.saer-diagram-flow-backing {
  fill: #F9F6F0;
  stroke: none;
}
.saer-diagram-out-of-scope .saer-diagram-shape {
  stroke: #6B655C;
  stroke-dasharray: 0 5;
  stroke-linecap: round;
}
.saer-diagram-out-of-scope .saer-diagram-flow-arrow {
  fill: #6B655C;
}
.saer-diagram-badge {
  stroke: #FAF8F2;
  stroke-width: 3;
}
.saer-diagram-badge-count {
  fill: #FAF8F2;
  stroke: none;
  font-weight: 600;
  text-anchor: middle;
  dominant-baseline: central;
}
.saer-diagram-badge-primary .saer-diagram-badge-count {
  font-size: 11px;
}
.saer-diagram-badge-secondary .saer-diagram-badge-count {
  font-size: 9px;
}
.saer-diagram-badge-mark {
  fill: #FAF8F2;
  stroke: none;
  font-size: 9px;
  font-weight: 700;
  text-anchor: middle;
  dominant-baseline: central;
}
.saer-diagram-badge-flag {
  stroke-linejoin: round;
}
.saer-diagram-tone-critical {
  fill: #C14339;
}
.saer-diagram-tone-high {
  fill: #A85E1D;
}
.saer-diagram-tone-medium {
  fill: #46788A;
}
.saer-diagram-tone-low {
  fill: #4B6B50;
}
.saer-diagram-tone-neutral {
  fill: #756E63;
}
.saer-diagram-tone-flag {
  fill: #38342E;
}

.saer-diagram-tone-low { fill: #4B6B50; stroke: #4B6B50; stroke-width: 3; }
.saer-diagram-tone-low + .saer-diagram-badge-count, .saer-diagram-tone-low + .saer-diagram-badge-count + .saer-diagram-badge-mark, .saer-diagram-tone-low + .saer-diagram-badge-mark { fill: #FAF8F2; }
.saer-diagram-tone-medium { fill: #46788A; stroke: #46788A; stroke-width: 3; }
.saer-diagram-tone-medium + .saer-diagram-badge-count, .saer-diagram-tone-medium + .saer-diagram-badge-count + .saer-diagram-badge-mark, .saer-diagram-tone-medium + .saer-diagram-badge-mark { fill: #FAF8F2; }
.saer-diagram-tone-high { fill: #A85E1D; stroke: #A85E1D; stroke-width: 3; }
.saer-diagram-tone-high + .saer-diagram-badge-count, .saer-diagram-tone-high + .saer-diagram-badge-count + .saer-diagram-badge-mark, .saer-diagram-tone-high + .saer-diagram-badge-mark { fill: #FAF8F2; }
.saer-diagram-tone-critical { fill: #C14339; stroke: #C14339; stroke-width: 3; }
.saer-diagram-tone-critical + .saer-diagram-badge-count, .saer-diagram-tone-critical + .saer-diagram-badge-count + .saer-diagram-badge-mark, .saer-diagram-tone-critical + .saer-diagram-badge-mark { fill: #FAF8F2; }
.saer-diagram-tone-neutral { fill: #756E63; stroke: #756E63; stroke-width: 3; }
.saer-diagram-tone-neutral + .saer-diagram-badge-count, .saer-diagram-tone-neutral + .saer-diagram-badge-count + .saer-diagram-badge-mark, .saer-diagram-tone-neutral + .saer-diagram-badge-mark { fill: #FAF8F2; }
.saer-diagram-tone-flag { fill: #38342E; stroke: #38342E; stroke-width: 3; }
.saer-diagram-tone-flag + .saer-diagram-badge-count, .saer-diagram-tone-flag + .saer-diagram-badge-count + .saer-diagram-badge-mark, .saer-diagram-tone-flag + .saer-diagram-badge-mark { fill: #FAF8F2; }</style><g transform=\"translate(-2, 328)\"><g class=\"saer-diagram-element\"><path class=\"saer-diagram-shape saer-diagram-boundary-curve\" d=\"M 2 2 C 72 13.667 278.667 72 422 72 C 565.333 72 788.667 13.667 862 2\"></path><text class=\"saer-diagram-label\" x=\"422\" y=\"91\"><tspan x=\"422\" dy=\"0\">Warehouse floor</tspan></text></g></g><g transform=\"translate(40, 80)\"><g class=\"saer-diagram-element\"><line class=\"saer-diagram-shape saer-diagram-store\" x1=\"0\" y1=\"0\" x2=\"150\" y2=\"0\"></line><line class=\"saer-diagram-shape saer-diagram-store\" x1=\"0\" y1=\"80\" x2=\"150\" y2=\"80\"></line><text class=\"saer-diagram-label\" x=\"75\" y=\"40\"><tspan x=\"75\" dy=\"0\">Stock</tspan></text><g class=\"saer-diagram-badge\" transform=\"translate(150, 0)\"><g class=\"saer-diagram-badge-primary\"><circle class=\"saer-diagram-tone-medium\" r=\"13\"></circle><text class=\"saer-diagram-badge-count\" y=\"-3\">1</text><text class=\"saer-diagram-badge-mark\" y=\"7.5\">M</text></g></g></g></g><g transform=\"translate(400, 60)\"><g class=\"saer-diagram-element\"><ellipse class=\"saer-diagram-shape saer-diagram-process\" cx=\"70\" cy=\"70\" rx=\"70\" ry=\"70\"></ellipse><text class=\"saer-diagram-label\" x=\"70\" y=\"70\"><tspan x=\"70\" dy=\"0\">Dispatch</tspan></text><g class=\"saer-diagram-badge\" transform=\"translate(140, 0)\"><g class=\"saer-diagram-badge-primary\"><circle class=\"saer-diagram-tone-high\" r=\"13\"></circle><text class=\"saer-diagram-badge-count\" y=\"-3\">1</text><text class=\"saer-diagram-badge-mark\" y=\"7.5\">H</text></g></g></g></g><g transform=\"translate(760, 70)\"><g class=\"saer-diagram-element\"><ellipse class=\"saer-diagram-shape saer-diagram-process\" cx=\"60\" cy=\"60\" rx=\"60\" ry=\"60\"></ellipse><text class=\"saer-diagram-label\" x=\"60\" y=\"60\"><tspan x=\"60\" dy=\"0\">Label printer</tspan></text></g></g><g transform=\"translate(40, 480)\"><g class=\"saer-diagram-element\"><rect class=\"saer-diagram-shape saer-diagram-actor\" width=\"140\" height=\"80\"></rect><text class=\"saer-diagram-label\" x=\"70\" y=\"40\"><tspan x=\"70\" dy=\"0\">Picker</tspan></text><g class=\"saer-diagram-badge\" transform=\"translate(140, 0)\"><g class=\"saer-diagram-badge-primary\"><circle class=\"saer-diagram-tone-high\" r=\"13\"></circle><text class=\"saer-diagram-badge-count\" y=\"-3\">1</text><text class=\"saer-diagram-badge-mark\" y=\"7.5\">H</text></g></g></g></g><g transform=\"translate(760, 480)\"><g class=\"saer-diagram-element\"><rect class=\"saer-diagram-shape saer-diagram-actor\" width=\"140\" height=\"80\"></rect><text class=\"saer-diagram-label\" x=\"70\" y=\"40\"><tspan x=\"70\" dy=\"0\">Courier</tspan></text><g class=\"saer-diagram-badge\" transform=\"translate(140, 0)\"><g class=\"saer-diagram-badge-primary\"><circle class=\"saer-diagram-tone-low\" r=\"13\"></circle><text class=\"saer-diagram-badge-count\" y=\"-3\">1</text><text class=\"saer-diagram-badge-mark\" y=\"7.5\">L</text></g></g></g></g><g class=\"saer-diagram-element\"><path class=\"saer-diagram-shape saer-diagram-flow\" d=\"M 190 120 L 400 130\"></path><path class=\"saer-diagram-flow-arrow\" d=\"M 400 130 L 381.687 136.136 L 382.353 122.152 Z\"></path><rect class=\"saer-diagram-flow-backing\" x=\"208.446\" y=\"82.874\" width=\"175.5\" height=\"34\"></rect><g class=\"saer-diagram-badge\" transform=\"translate(225.446, 99.874)\"><g class=\"saer-diagram-badge-primary\"><circle class=\"saer-diagram-tone-medium\" r=\"13\"></circle><text class=\"saer-diagram-badge-count\" y=\"-3\">1</text><text class=\"saer-diagram-badge-mark\" y=\"7.5\">M</text></g></g><text class=\"saer-diagram-flow-label\" x=\"311.196\" y=\"93.624\"><tspan x=\"311.196\" dy=\"0\">reserve the stock for the</tspan><tspan x=\"311.196\" dy=\"12.5\">order</tspan></text></g><g class=\"saer-diagram-element\"><path class=\"saer-diagram-shape saer-diagram-flow\" d=\"M 180 506.667 L 453.501 198.028\"></path><path class=\"saer-diagram-flow-arrow\" d=\"M 453.501 198.028 L 446.802 216.142 L 436.324 206.857 Z\"></path><rect class=\"saer-diagram-flow-backing\" x=\"234.5\" y=\"335.347\" width=\"164.5\" height=\"34\"></rect><g class=\"saer-diagram-badge\" transform=\"translate(251.5, 352.347)\"><g class=\"saer-diagram-badge-primary\"><circle class=\"saer-diagram-tone-high\" r=\"13\"></circle><text class=\"saer-diagram-badge-count\" y=\"-3\">1</text><text class=\"saer-diagram-badge-mark\" y=\"7.5\">H</text></g></g><text class=\"saer-diagram-flow-label\" x=\"331.75\" y=\"352.347\"><tspan x=\"331.75\" dy=\"0\">report the picked items</tspan></text></g><g class=\"saer-diagram-element\"><path class=\"saer-diagram-shape saer-diagram-flow\" d=\"M 760 506.667 L 486.499 198.028\"></path><path class=\"saer-diagram-flow-arrow\" d=\"M 486.499 198.028 L 503.676 206.857 L 493.198 216.142 Z\"></path><path class=\"saer-diagram-flow-arrow\" d=\"M 760 506.667 L 742.823 497.838 L 753.301 488.552 Z\"></path><rect class=\"saer-diagram-flow-backing\" x=\"569.75\" y=\"343.347\" width=\"107\" height=\"18\"></rect><text class=\"saer-diagram-flow-label\" x=\"623.25\" y=\"352.347\"><tspan x=\"623.25\" dy=\"0\">collect the parcel</tspan></text></g><g class=\"saer-diagram-element\"><path class=\"saer-diagram-shape saer-diagram-flow\" d=\"M 540 130 L 760 130\"></path><path class=\"saer-diagram-flow-arrow\" d=\"M 760 130 L 742 137 L 742 123 Z\"></path><rect class=\"saer-diagram-flow-backing\" x=\"580\" y=\"121\" width=\"140\" height=\"18\"></rect><text class=\"saer-diagram-flow-label\" x=\"650\" y=\"130\"><tspan x=\"650\" dy=\"0\">print the shipping label</tspan></text></g><g class=\"saer-diagram-element\"><path class=\"saer-diagram-shape saer-diagram-flow\" d=\"M 180 533.333 L 470 620 L 760 533.333\"></path><path class=\"saer-diagram-flow-arrow\" d=\"M 760 533.333 L 744.758 545.194 L 740.749 531.781 Z\"></path><rect class=\"saer-diagram-flow-backing\" x=\"251\" y=\"559.667\" width=\"148\" height=\"34\"></rect><g class=\"saer-diagram-badge\" transform=\"translate(268, 576.667)\"><g class=\"saer-diagram-badge-primary\"><circle class=\"saer-diagram-tone-low\" r=\"13\"></circle><text class=\"saer-diagram-badge-count\" y=\"-3\">1</text><text class=\"saer-diagram-badge-mark\" y=\"7.5\">L</text></g></g><text class=\"saer-diagram-flow-label\" x=\"340\" y=\"576.667\"><tspan x=\"340\" dy=\"0\">hand over the parcel</tspan></text></g></svg>
"), format: "svg", alt: "Shipping an order", fit: "contain", width: 100%, height: 100%)
],
)
]

#heading(level: 1)[#"Two diagrams threat register"]

#table(columns: 6,
table.header([#"Number"], [#"Title"], [#"Elements"], [#"Category"], [#"Severity"], [#"Status"]),
[#link(<threat-1>)[#"1"]], [#"Account takeover by credential stuffing"], [#"Shopper, browse the catalogue and fill a basket"], [#"Spoofing (STRIDE)"], [#saer-badge("High", rgb("#A85E1D"))], [#saer-badge("Open", rgb("#C14339"))],
[#link(<threat-2>)[#"2"]], [#"Basket price changed in the page"], [#"Web shop, return the rendered page"], [#"Tampering (STRIDE)"], [#saer-badge("Critical", rgb("#C14339"))], [#saer-badge("Mitigated", rgb("#4B6B50"))],
[#link(<threat-3>)[#"3"]], [#"Unpublished listings readable"], [#"Catalogue, read the product listings"], [#"Confidentiality (CIA)"], [#saer-badge("Medium", rgb("#46788A"))], [#saer-badge("Accepted risk", rgb("#A85E1D"))],
[#link(<threat-4>)[#"4"]], [#"Card data disclosed in transit"], [#"The whole model, Payment gateway, authorise the card payment"], [#"Information disclosure (STRIDE)"], [#saer-badge("High", rgb("#A85E1D"))], [#saer-badge("Transferred", rgb("#46788A"))],
[#link(<threat-6>)[#"6"]], [#"Shopper denies placing an order"], [#"Order ledger, record the paid order"], [#"Repudiation (STRIDE)"], [#saer-badge("Low", rgb("#4B6B50"))], [#saer-badge("Mitigated", rgb("#4B6B50"))],
[#link(<threat-7>)[#"7"]], [#"Forged payment callback"], [#"card network callback"], [#"Callback integrity (Payments checklist)"], [#saer-badge("Undecided", rgb("#756E63"))], [#saer-badge("Open", rgb("#C14339"))],
[#link(<threat-8>)[#"8"]], [#"Stock held by abandoned reservations"], [#"Stock, reserve the stock for the order"], [#"Denial of service (STRIDE)"], [#saer-badge("Medium", rgb("#46788A"))], [#saer-badge("Open", rgb("#C14339"))],
[#link(<threat-9>)[#"9"]], [#"Courier learns more than the address"], [#"Courier, hand over the parcel"], [#"Data disclosure (LINDDUN)"], [#saer-badge("Low", rgb("#4B6B50"))], [#saer-badge("Open", rgb("#C14339"))],
[#link(<threat-10>)[#"10"]], [#"Picker overrides a dispatch hold"], [#"Picker, Dispatch, report the picked items"], [#"Elevation of privilege (STRIDE)"], [#saer-badge("High", rgb("#A85E1D"))], [#saer-badge("Open", rgb("#C14339"))],
[#link(<threat-11>)[#"11"]], [#"Refund policy abused"], [#"None"], [#"Integrity (CIA)"], [#saer-badge("Low", rgb("#4B6B50"))], [#saer-badge("Open", rgb("#C14339"))],
)

#heading(level: 2)[#"Assumptions that apply to the model"]

#list(tight: false, [#saer-lead[#saer-badge("Valid", rgb("#4B6B50"))]

#"The payment provider holds its own card data certification."], [#saer-lead[#saer-badge("Unconfirmed", rgb("#756E63"))]

#"Every courier is vetted by the carrier."])

#heading(level: 2)[#"Threat 1: Account takeover by credential stuffing"] <threat-1>

#saer-facts(list([#strong[#"Elements"]#": "#"Shopper, browse the catalogue and fill a basket"], [#strong[#"Category"]#": "#"Spoofing (STRIDE)"], [#strong[#"Severity"]#": "#saer-badge("High", rgb("#A85E1D"))], [#strong[#"Status"]#": "#saer-badge("Open", rgb("#C14339"))], [#strong[#"Flags"]#": "#"None"]))

#saer-lead[#strong[#"Description"]]

#"Reused passwords from another breach sign in as the shopper."

#saer-lead[#strong[#"Mitigations"]]

#list(tight: false, [#saer-lead[#saer-badge("Proposed", rgb("#756E63"))#" "#strong[#"Sign-in throttling"]]

#"Throttle sign-in attempts:"

#list([#"per account"], [#"per network address"])])

#saer-lead[#strong[#"Assumptions"]]

#"None recorded."

#heading(level: 2)[#"Threat 2: Basket price changed in the page"] <threat-2>

#saer-facts(list([#strong[#"Elements"]#": "#"Web shop, return the rendered page"], [#strong[#"Category"]#": "#"Tampering (STRIDE)"], [#strong[#"Severity"]#": "#saer-badge("Critical", rgb("#C14339"))], [#strong[#"Status"]#": "#saer-badge("Mitigated", rgb("#4B6B50"))], [#strong[#"Flags"]#": "#"None"]))

#saer-lead[#strong[#"Description"]]

#"The page carries the price back with the basket, so an edited page could set its own."

#saer-lead[#strong[#"Mitigations"]]

#list(tight: false, [#saer-lead[#saer-badge("Implemented", rgb("#46788A"))]

#"The server prices the basket from the catalogue and ignores any price the page sends."], [#saer-lead[#saer-badge("Verified", rgb("#4B6B50"))#" "#strong[#"Signed basket"]]

#"The basket token is signed, and a changed token is refused."])

#saer-lead[#strong[#"Assumptions"]]

#"None recorded."

#heading(level: 2)[#"Threat 3: Unpublished listings readable"] <threat-3>

#saer-facts(list([#strong[#"Elements"]#": "#"Catalogue, read the product listings"], [#strong[#"Category"]#": "#"Confidentiality (CIA)"], [#strong[#"Severity"]#": "#saer-badge("Medium", rgb("#46788A"))], [#strong[#"Status"]#": "#saer-badge("Accepted risk", rgb("#A85E1D"))], [#strong[#"Flags"]#": "#"None"]))

#saer-lead[#strong[#"Description"]]

#"A guessed listing address shows a product before launch:"

#list([#"its draft price"], [#"its launch date"])

#saer-lead[#strong[#"Mitigations"]]

#"None recorded."

#saer-lead[#strong[#"Assumptions"]]

#"None recorded."

#heading(level: 2)[#"Threat 4: Card data disclosed in transit"] <threat-4>

#saer-facts(list([#strong[#"Elements"]#": "#"The whole model, Payment gateway, authorise the card payment"], [#strong[#"Category"]#": "#"Information disclosure (STRIDE)"], [#strong[#"Severity"]#": "#saer-badge("High", rgb("#A85E1D"))], [#strong[#"Status"]#": "#saer-badge("Transferred", rgb("#46788A"))], [#strong[#"Flags"]#": "#"None"]))

#saer-lead[#strong[#"Description"]]

#"None recorded."

#saer-lead[#strong[#"Mitigations"]]

#"None recorded."

#saer-lead[#strong[#"Assumptions"]]

#list(tight: false, [#saer-lead[#saer-badge("Valid", rgb("#4B6B50"))]

#"The payment provider holds its own card data certification."])

#heading(level: 2)[#"Threat 6: Shopper denies placing an order"] <threat-6>

#saer-facts(list([#strong[#"Elements"]#": "#"Order ledger, record the paid order"], [#strong[#"Category"]#": "#"Repudiation (STRIDE)"], [#strong[#"Severity"]#": "#saer-badge("Low", rgb("#4B6B50"))], [#strong[#"Status"]#": "#saer-badge("Mitigated", rgb("#4B6B50"))], [#strong[#"Flags"]#": "#saer-badge("Mitigated without implemented work", rgb("#A85E1D"))]))

#saer-lead[#strong[#"Description"]]

#"None recorded."

#saer-lead[#strong[#"Mitigations"]]

#list(tight: false, [#saer-lead[#saer-badge("Proposed", rgb("#756E63"))]

#"Write an audit entry with each ledger change."])

#saer-lead[#strong[#"Assumptions"]]

#"None recorded."

#heading(level: 2)[#"Threat 7: Forged payment callback"] <threat-7>

#saer-facts(list([#strong[#"Elements"]#": "#"card network callback"], [#strong[#"Category"]#": "#"Callback integrity (Payments checklist)"], [#strong[#"Severity"]#": "#saer-badge("Undecided", rgb("#756E63"))], [#strong[#"Status"]#": "#saer-badge("Open", rgb("#C14339"))], [#strong[#"Flags"]#": "#saer-badge("Rests on an invalidated assumption", rgb("#C14339"))]))

#saer-lead[#strong[#"Description"]]

#"A callback that is not from the card network marks an order paid."

#saer-lead[#strong[#"Mitigations"]]

#"None recorded."

#saer-lead[#strong[#"Assumptions"]]

#list(tight: false, [#saer-lead[#saer-badge("Invalidated", rgb("#C14339"))]

#"The card network signs every callback it sends."])

#heading(level: 2)[#"Threat 8: Stock held by abandoned reservations"] <threat-8>

#saer-facts(list([#strong[#"Elements"]#": "#"Stock, reserve the stock for the order"], [#strong[#"Category"]#": "#"Denial of service (STRIDE)"], [#strong[#"Severity"]#": "#saer-badge("Medium", rgb("#46788A"))], [#strong[#"Status"]#": "#saer-badge("Open", rgb("#C14339"))], [#strong[#"Flags"]#": "#"None"]))

#saer-lead[#strong[#"Description"]]

#"None recorded."

#saer-lead[#strong[#"Mitigations"]]

#list(tight: false, [#saer-lead[#saer-badge("Implemented", rgb("#46788A"))#" "#strong[#"Reservation expiry"]]

#"A reservation lapses after thirty minutes, and a hold outlives no reservation."])

#saer-lead[#strong[#"Assumptions"]]

#"None recorded."

#heading(level: 2)[#"Threat 9: Courier learns more than the address"] <threat-9>

#saer-facts(list([#strong[#"Elements"]#": "#"Courier, hand over the parcel"], [#strong[#"Category"]#": "#"Data disclosure (LINDDUN)"], [#strong[#"Severity"]#": "#saer-badge("Low", rgb("#4B6B50"))], [#strong[#"Status"]#": "#saer-badge("Open", rgb("#C14339"))], [#strong[#"Flags"]#": "#"None"]))

#saer-lead[#strong[#"Description"]]

#"None recorded."

#saer-lead[#strong[#"Mitigations"]]

#"None recorded."

#saer-lead[#strong[#"Assumptions"]]

#list(tight: false, [#saer-lead[#saer-badge("Unconfirmed", rgb("#756E63"))]

#"Every courier is vetted by the carrier."])

#heading(level: 2)[#"Threat 10: Picker overrides a dispatch hold"] <threat-10>

#saer-facts(list([#strong[#"Elements"]#": "#"Picker, Dispatch, report the picked items"], [#strong[#"Category"]#": "#"Elevation of privilege (STRIDE)"], [#strong[#"Severity"]#": "#saer-badge("High", rgb("#A85E1D"))], [#strong[#"Status"]#": "#saer-badge("Open", rgb("#C14339"))], [#strong[#"Flags"]#": "#"None"]))

#saer-lead[#strong[#"Description"]]

#"None recorded."

#saer-lead[#strong[#"Mitigations"]]

#list(tight: false, [#saer-lead[#saer-badge("Implemented", rgb("#46788A"))#" "#strong[#"Reservation expiry"]]

#"A reservation lapses after thirty minutes, and a hold outlives no reservation."])

#saer-lead[#strong[#"Assumptions"]]

#"None recorded."

#heading(level: 2)[#"Threat 11: Refund policy abused"] <threat-11>

#saer-facts(list([#strong[#"Elements"]#": "#"None"], [#strong[#"Category"]#": "#"Integrity (CIA)"], [#strong[#"Severity"]#": "#saer-badge("Low", rgb("#4B6B50"))], [#strong[#"Status"]#": "#saer-badge("Open", rgb("#C14339"))], [#strong[#"Flags"]#": "#"None"]))

#saer-lead[#strong[#"Description"]]

#"Not tied to one element: the policy itself is the weakness."

#saer-lead[#strong[#"Mitigations"]]

#"None recorded."

#saer-lead[#strong[#"Assumptions"]]

#"None recorded."