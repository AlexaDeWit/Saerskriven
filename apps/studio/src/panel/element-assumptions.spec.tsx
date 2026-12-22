import { elementOf, type ElementId } from '@saerskriven/model';
import { softHyphen } from '@saerskriven/model/fixtures';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  currentAnnouncement,
  resetAnnouncements,
} from '../canvas/announcements.js';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import {
  actorElement,
  firstAssumption,
  firstThreat,
  present,
  processElement,
  recordedModel,
  sampleElement,
  undoable,
} from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import {
  button,
  describedNumbers,
  detailsTab,
  noop,
  textbox,
} from '../ui/ui.fixtures.js';
import {
  chooseFrom,
  editorTimeout,
  linkRecord,
  refusedProse,
  writeRecord,
} from './panel.fixtures.js';
import {
  ElementPropertiesEditor,
  type ElementPropertyDrafts,
} from './element-properties.js';
import { ThreatPanel } from './threat-panel.js';

const showPanel = (selection: ElementId): void => {
  dispatch(Action.Select({ elementIds: [selection] }));
  render(
    <ThreatPanel
      drafts={new Map()}
      focusing={false}
      onClose={noop}
      onFocused={noop}
      onToggleWidth={noop}
      subject={{
        kind: 'element',
        element: elementOf(sampleElement(selection)),
      }}
      wide={false}
    />,
  );
};

const showDetails = async (
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> => {
  await user.click(screen.getByRole('tab', { name: /^Details/u }));
};

const linkToProcess = (): void => {
  act(() => {
    dispatch(
      Action.LinkAssumptionToElement({
        assumptionId: firstAssumption,
        elementId: processElement,
      }),
    );
  });
};

const foldedAssumption = (): HTMLElement =>
  screen.getByRole('button', {
    name: new RegExp(`^Assumption 1, ${recordedModel.assumptions[0].prose}`),
    expanded: false,
  });

const undo = (): void => {
  act(() => {
    dispatch(Action.Undo());
  });
};

describe(
  "an element's assumptions on its Details tab",
  () => {
    beforeEach(() => {
      modelStore.setState(initialState(recordedModel), true);
      resetAnnouncements();
    });

    afterEach(() => {
      cleanup();
    });

    it('writes one unconfirmed assumption on the element alone, open with focus on its row, which one undo removes', async () => {
      const user = userEvent.setup();
      showPanel(processElement);
      await showDetails(user);
      expect(screen.queryByRole('group', { name: /^Assumptions/u })).toBeNull();

      await user.click(button('Add assumption'));
      expect(document.activeElement).toBe(
        textbox('Find or write an assumption'),
      );
      expect(present()).toBe(recordedModel);

      await user.keyboard('The admin port listens on localhost only.{Enter}');

      expect(present().assumptions.at(-1)).toMatchObject({
        prose: 'The admin port listens on localhost only.',
        status: 'unconfirmed',
        threats: [],
        elements: [processElement],
        appliesToModel: false,
      });
      expect(document.activeElement).toBe(
        screen.getByRole('button', {
          name: 'Assumption 1, The admin port listens on localhost only.',
          expanded: true,
        }),
      );
      expect(
        screen.queryByRole('textbox', { name: 'Find or write an assumption' }),
      ).toBeNull();
      expect(currentAnnouncement().message).toBe('Assumption 1 added.');
      expect(undoable()).toBe(1);
      undo();
      expect(present()).toBe(recordedModel);
    });

    it('puts the field away on Escape with focus back on its word, writing nothing', async () => {
      const user = userEvent.setup();
      showPanel(processElement);
      await showDetails(user);

      await user.click(button('Add assumption'));
      await user.keyboard('The admin port{Escape}');

      expect(document.activeElement).toBe(button('Add assumption'));
      expect(screen.queryByRole('group', { name: /^Assumptions/u })).toBeNull();
      expect(present()).toBe(recordedModel);
    });

    it('keeps text the model refuses in the field, with the reason announced', async () => {
      const user = userEvent.setup();
      showPanel(processElement);
      await showDetails(user);

      await writeRecord('assumption', refusedProse);

      const finder = textbox('Find or write an assumption');
      expect(finder).toHaveProperty('value', refusedProse);
      expect(finder.getAttribute('aria-invalid')).toBe('true');
      expect(currentAnnouncement().message).toContain(
        'Find or write an assumption',
      );
      expect(present()).toBe(recordedModel);
    });

    it('holds a refused edit of an assumption through a remount', async () => {
      const user = userEvent.setup();
      const drafts: ElementPropertyDrafts = new Map();
      linkToProcess();
      const before = present();
      const editor = (
        <ElementPropertiesEditor drafts={drafts} elementId={processElement} />
      );
      const shown = render(editor);
      await user.click(foldedAssumption());
      await user.click(textbox('Assumption 1'));
      await user.keyboard(softHyphen);
      await user.tab();
      expect(textbox('Assumption 1').getAttribute('aria-invalid')).toBe('true');
      shown.unmount();

      render(editor);

      expect(textbox('Assumption 1')).toHaveProperty(
        'value',
        `${recordedModel.assumptions[0].prose}${softHyphen}`,
      );
      expect(textbox('Assumption 1').getAttribute('aria-invalid')).toBe('true');
      expect(present()).toBe(before);
    });

    it('links an existing assumption, keeping its threat links, and says on its row that a threat holds it too', async () => {
      const user = userEvent.setup();
      showPanel(processElement);
      await showDetails(user);

      await linkRecord('assumption', recordedModel.assumptions[0].prose);

      expect(present().assumptions).toMatchObject([
        {
          id: firstAssumption,
          threats: [firstThreat],
          elements: [processElement],
        },
      ]);
      expect(undoable()).toBe(1);
      expect(describedNumbers(foldedAssumption())).toEqual([1]);
      expect(document.activeElement).toBe(foldedAssumption());
    });

    it('keeps an assumption on its threat when its element link goes', async () => {
      const user = userEvent.setup();
      linkToProcess();
      showPanel(processElement);
      await showDetails(user);
      await user.click(foldedAssumption());

      await user.click(button('Unlink assumption 1'));

      expect(present().assumptions).toMatchObject([
        { id: firstAssumption, threats: [firstThreat], elements: [] },
      ]);
      expect(document.activeElement).toBe(button('Add assumption'));
    });

    it('removes an assumption whose last reference was the element, and one undo restores it', async () => {
      const user = userEvent.setup();
      linkToProcess();
      act(() => {
        dispatch(
          Action.UnlinkAssumption({
            assumptionId: firstAssumption,
            threatId: firstThreat,
          }),
        );
      });
      const before = present();
      showPanel(processElement);
      await showDetails(user);
      await user.click(foldedAssumption());

      await user.click(button('Unlink assumption 1'));

      expect(present().assumptions).toEqual([]);
      undo();
      expect(present()).toBe(before);
    });

    it('changes the status in place as one undo step, and the Details tab counts the unconfirmed ones only while there are any', async () => {
      const user = userEvent.setup();
      linkToProcess();
      act(() => {
        dispatch(
          Action.SetAssumptionStatus({
            assumptionId: firstAssumption,
            status: 'unconfirmed',
          }),
        );
      });
      showPanel(processElement);
      expect(
        screen.getByRole('tab', {
          name: 'Details, 1 unconfirmed assumption',
        }),
      ).toBeDefined();
      await showDetails(user);
      await user.click(foldedAssumption());
      const before = undoable();

      await chooseFrom('Assumption 1 status', 'Valid');

      expect(present().assumptions[0].status).toBe('valid');
      expect(undoable()).toBe(before + 1);
      expect(detailsTab().textContent).toBe('Details');
    });

    it('lists nothing on an element no assumption links', async () => {
      const user = userEvent.setup();
      linkToProcess();
      showPanel(actorElement);
      await showDetails(user);

      expect(
        screen.queryByRole('button', { name: /^Assumption 1/u }),
      ).toBeNull();
      expect(screen.queryByRole('group', { name: /^Assumptions/u })).toBeNull();
      expect(button('Add assumption')).toBeDefined();
    });
  },
  editorTimeout,
);
