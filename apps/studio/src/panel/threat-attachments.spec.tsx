import type { ElementId, Threat } from '@saerskriven/model';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Action } from '../store/actions.js';
import { FileLifecycle, initialState } from '../store/state.js';
import {
  actorElement,
  foreignSource,
  mainDiagram,
  newNote,
  processElement,
  sampleModel,
  sampleThreat,
  storeElement,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { noop } from '../ui/ui.fixtures.js';
import {
  attachments,
  editorTimeout,
  toggleAttachment,
} from './panel.fixtures.js';
import { AttachmentLine } from './threat-attachments.js';

const heard = () => vi.fn<(elementId: ElementId) => void>();

const showAttachments = (
  elements: ElementId[],
  handlers: {
    readonly onAttach?: (elementId: ElementId) => void;
    readonly onDetach?: (elementId: ElementId) => void;
    readonly onModelLink?: (applies: boolean) => void;
  } = {},
  appliesToModel = false,
): void => {
  render(
    <AttachmentLine
      onAttach={handlers.onAttach ?? noop}
      onDetach={handlers.onDetach ?? noop}
      onModelLink={handlers.onModelLink ?? noop}
      threat={{ ...sampleThreat, elements, appliesToModel }}
    />,
  );
};

const list = (): HTMLElement =>
  screen.getByRole('list', { name: 'Attached elements' });

const places = (pressed?: boolean): readonly (string | undefined)[] =>
  within(list())
    .getAllByRole('button', { pressed })
    .map(
      (option) =>
        option.querySelector('[data-option-label]')?.textContent ?? undefined,
    );

function Attached({
  elements = [actorElement, storeElement],
}: {
  readonly elements?: readonly ElementId[];
}) {
  const [threat, setThreat] = useState<Threat>({
    ...sampleThreat,
    elements: [...elements],
  });
  return (
    <AttachmentLine
      onAttach={(id) => {
        setThreat({ ...threat, elements: [...threat.elements, id] });
      }}
      onDetach={(id) => {
        setThreat({
          ...threat,
          elements: threat.elements.filter((held) => held !== id),
        });
      }}
      onModelLink={noop}
      threat={threat}
    />
  );
}

describe(
  'what a threat is on',
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(sampleModel), true);
    });

    it('is one line naming every element, with no list until it is asked for', () => {
      showAttachments([actorElement, processElement]);

      expect(attachments().textContent).toContain('Reader, Studio');
      expect(screen.queryByRole('list')).toBeNull();
    });

    it('names the whole model first, and says where the threat is on nothing', () => {
      showAttachments([actorElement], {}, true);
      expect(attachments().textContent).toContain('The whole model, Reader');
    });

    it('says so where the threat is on nothing', () => {
      showAttachments([]);
      expect(attachments().textContent).toContain('No element');
    });

    it('lists the whole model, then what the threat is on, then the rest', async () => {
      const user = userEvent.setup();
      showAttachments([storeElement]);

      await user.click(attachments());

      expect(places().slice(0, 2)).toEqual(['The whole model', 'Models']);
      expect(places(true)).toEqual(['Models']);
      expect(places()).toHaveLength(sampleModel.elements.length + 1);
    });

    it('takes the threat off an element it is on, and puts it on one it is not', async () => {
      const onAttach = heard();
      const onDetach = heard();
      showAttachments([actorElement, processElement], { onAttach, onDetach });

      await toggleAttachment('Studio');
      await toggleAttachment('Models');

      expect(onDetach).toHaveBeenCalledExactlyOnceWith(processElement);
      expect(onAttach).toHaveBeenCalledExactlyOnceWith(storeElement);
    });

    it.each([true, false])(
      'hands back the other answer for the whole model where it applies is %s',
      async (applies) => {
        const onModelLink = vi.fn<(applies: boolean) => void>();
        showAttachments([actorElement], { onModelLink }, applies);

        await toggleAttachment('The whole model');

        expect(onModelLink).toHaveBeenCalledExactlyOnceWith(!applies);
      },
    );

    it('stays open in one order as things go on and off, and rests on the line when it closes', async () => {
      const user = userEvent.setup();
      render(<Attached />);
      await user.click(attachments());
      const before = places();

      await toggleAttachment('Reader');
      await toggleAttachment('Studio');

      expect(places()).toEqual(before);
      expect(new Set(places(true))).toEqual(new Set(['Studio', 'Models']));
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('list')).toBeNull();
      expect(document.activeElement).toBe(attachments());
    });

    it('still offers the text a threat was on once it is off, while the open file keeps no threat on a text', async () => {
      const user = userEvent.setup();
      const drawn = { ...newNote('note-scope', 'Not at night'), name: 'Hours' };
      const spare = { ...newNote('note-spare', 'Later'), name: 'Plan' };
      for (const element of [drawn, spare]) {
        dispatch(
          Action.AddElement({
            diagramId: mainDiagram,
            element,
            decimals: undefined,
          }),
        );
      }
      modelStore.setState({
        file: FileLifecycle.Opened({
          name: 'model.json',
          source: foreignSource,
        }),
      });
      render(<Attached elements={[actorElement, drawn.id]} />);
      await user.click(attachments());

      await toggleAttachment('Not at night');
      expect(document.activeElement?.textContent).toContain('Not at night');
      expect(places(true)).toEqual(['Reader']);
      expect(places()).not.toContain('Later');

      await toggleAttachment('Not at night');
      expect(places(true)).toEqual(['Reader', 'Not at night']);
    });
  },
  editorTimeout,
);
