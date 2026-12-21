import { Cross1Icon } from '@radix-ui/react-icons';
import { boxOfPoints, type CanvasEdge } from '@saerskriven/canvas';
import { useId, type RefObject } from 'react';
import { IconCommandButton } from '../commands/command-button.js';
import { useTranslator } from '../messages/locale.js';
import { ControlTooltip } from '../ui/control-tooltip.js';
import { VisuallyHidden } from '../ui/visually-hidden.js';
import { CanvasToolbar } from './canvas-toolbar.js';
import { FlowEndpointCommands } from './selection-controls.js';
import { strokeGlyph } from './stroke-glyph.js';
import toolbox from './toolbox.module.css';

/** A single route toolbar beside the flow, bounded by the viewport and pane. */
export function FlowRouteToolbar({
  edge,
  panelCover,
  toolbar,
  help,
  placing,
  cancel,
}: {
  readonly edge: CanvasEdge;
  readonly panelCover: number;
  readonly toolbar: RefObject<HTMLFieldSetElement | null>;
  readonly help: string;
  readonly placing: boolean;
  readonly cancel: () => void;
}) {
  const { t } = useTranslator();
  const description = useId();
  const route = boxOfPoints([edge.source, ...edge.waypoints, edge.target]);
  return (
    <CanvasToolbar
      anchor={{
        centreX: (edge.source.x + edge.target.x) / 2,
        top: route?.minY ?? edge.source.y,
        bottom: route?.maxY ?? edge.source.y,
      }}
      describedBy={description}
      flowRoute
      label={t('tools.flow-route')}
      panelCover={panelCover}
      toolbar={toolbar}
    >
      <IconCommandButton
        className={toolbox.control}
        command="add-bend"
        description={help}
      >
        {strokeGlyph(<path d="M2 12 8 4l6 8M8 1v6M5 4h6" />)}
      </IconCommandButton>
      <FlowEndpointCommands inline />
      <VisuallyHidden id={description}>{help}</VisuallyHidden>
      {placing && (
        <ControlTooltip content={t('tools.cancel')}>
          <button
            aria-label={t('tools.cancel')}
            className={toolbox.control}
            onClick={cancel}
            type="button"
          >
            <Cross1Icon aria-hidden="true" />
          </button>
        </ControlTooltip>
      )}
    </CanvasToolbar>
  );
}
