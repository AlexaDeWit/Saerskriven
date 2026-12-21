import { elementOf, type ElementId } from '@saerskriven/model';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetAnnouncements } from '../canvas/announcements.js';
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
  existingOptions,
} from './panel.fixtures.js';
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

    it('opens an empty row on Add, and its first commit adds one unconfirmed assumption on the element alone, which one undo removes', async () => {
      const user = userEvent.setup();
      showPanel(processElement);
      await showDetails(user);

      await user.click(button('Add assumption'));
      expect(document.activeElement).toBe(textbox('Assumption 1'));
      expect(present()).toBe(recordedModel);

      await user.keyboard('The admin port listens on localhost only.');
      await user.tab();

      expect(present().assumptions.at(-1)).toMatchObject({
        prose: 'The admin port listens on localhost only.',
        status: 'unconfirmed',
        threats: [],
        elements: [processElement],
        appliesToModel: false,
      });
      expect(undoable()).toBe(1);
      undo();
      expect(present()).toBe(recordedModel);
    });

    it('links an existing assumption, keeping its threat links, and says on its row that a threat holds it too', async () => {
      const user = userEvent.setup();
      showPanel(processElement);
      await showDetails(user);

      await user.click(
        screen.getByRole('button', { name: 'Existing assumption' }),
      );
      await user.click(existingOptions()[0]);
      await user.click(button('Link existing assumption'));

      expect(present().assumptions).toMatchObject([
        {
          id: firstAssumption,
          threats: [firstThreat],
          elements: [processElement],
        },
      ]);
      expect(describedNumbers(foldedAssumption())).toEqual([1]);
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

      expect(screen.queryByRole('button', { name: /^Assumption 1/u })).toBe(
        null,
      );
      expect(button('Add assumption')).toBeDefined();
    });
  },
  editorTimeout,
);
