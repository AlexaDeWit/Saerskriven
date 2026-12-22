import {
  diagramId,
  drawnAt,
  drawnFixture,
  drawnOnto,
  elementId,
  redrawn,
  softHyphen,
  validModelFixture,
  sharedModel,
} from '@saerskriven/model/fixtures';
import { locales } from '@saerskriven/i18n';
import {
  act,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { withLanguage } from '../messages/locale.fixtures.js';
import { inLocale } from '../messages/messages.fixtures.js';
import { Action } from '../store/actions.js';
import { initialState } from '../store/state.js';
import { newNote } from '../store/store.fixtures.js';
import { dispatch, modelStore } from '../store/store.js';
import { button, textbox } from '../ui/ui.fixtures.js';
import {
  ElementPropertiesEditor,
  type ElementPropertyDrafts,
} from './element-properties.js';
import { chooseFrom, editorTimeout } from './panel.fixtures.js';

const base = drawnOnto(drawnFixture(validModelFixture), [
  newNote('element-note', 'Rollout plan'),
]);
const flagCases = [
  ['element-customer', 'Provides authentication', 'providesAuthentication'],
  ['element-api', 'Handles card payments', 'handlesCardPayment'],
  ['element-api', 'Handles goods or services', 'handlesGoodsOrServices'],
  ['element-api', 'Web application', 'isWebApplication'],
  ['element-db', 'Log store', 'isALog'],
  ['element-db', 'Encrypted storage', 'isEncrypted'],
  ['element-db', 'Signed storage', 'isSigned'],
  ['element-db', 'Stores credentials', 'storesCredentials'],
  ['element-db', 'Stores inventory', 'storesInventory'],
  ['element-order-flow', 'Encrypted flow', 'isEncrypted'],
  ['element-order-flow', 'Public network', 'isPublicNetwork'],
];
const offeredProperties = [
  ['element-customer', ['Provides authentication', 'Out of scope']],
  [
    'element-api',
    [
      'Handles card payments',
      'Handles goods or services',
      'Web application',
      'Privilege level',
      'Out of scope',
    ],
  ],
  [
    'element-db',
    [
      'Log store',
      'Encrypted storage',
      'Signed storage',
      'Stores credentials',
      'Stores inventory',
    ],
  ],
  [
    'element-order-flow',
    [
      'Encrypted flow',
      'Public network',
      'Protocol',
      'Crossed trust boundaries',
      'Out of scope',
    ],
  ],
  [
    'element-perimeter',
    ['Contained elements', 'Crossing flows', 'Out of scope'],
  ],
  ['element-note', ['Out of scope']],
] as const;
const clearedByButton = [
  [
    'element-api',
    'privilege-level',
    {
      'en-CA': ['Privilege level', 'Remove Privilege level'],
      'fr-CA': ['Niveau de privilège', 'Retirer Niveau de privilège'],
      sv: ['Behörighetsnivå', 'Ta bort Behörighetsnivå'],
    },
  ],
  [
    'element-order-flow',
    'protocol',
    {
      'en-CA': ['Protocol', 'Remove Protocol'],
      'fr-CA': ['Protocole', 'Retirer Protocole'],
      sv: ['Protokoll', 'Ta bort Protokoll'],
    },
  ],
  [
    'element-order-flow',
    'crossed-trust-boundaries',
    {
      'en-CA': [
        'Crossed trust boundaries None',
        'Remove Crossed trust boundaries',
      ],
      'fr-CA': [
        'Frontières de confiance franchies Aucun élément',
        'Retirer Frontières de confiance franchies',
      ],
      sv: [
        'Korsade förtroendegränser Inga',
        'Ta bort Korsade förtroendegränser',
      ],
    },
  ],
  [
    'element-perimeter',
    'contained-elements',
    {
      'en-CA': ['Contained elements None', 'Remove Contained elements'],
      'fr-CA': ['Éléments contenus Aucun élément', 'Retirer Éléments contenus'],
      sv: ['Innehållna objekt Inga', 'Ta bort Innehållna objekt'],
    },
  ],
  [
    'element-perimeter',
    'crossing-flows',
    {
      'en-CA': ['Crossing flows None', 'Remove Crossing flows'],
      'fr-CA': [
        'Flux qui la franchissent Aucun élément',
        'Retirer Flux qui la franchissent',
      ],
      sv: ['Korsande flöden Inga', 'Ta bort Korsande flöden'],
    },
  ],
] as const;
const current = (id: string) =>
  drawnAt(modelStore.getState().present).find((element) => element.id === id);

const open = (id: string, drafts?: ElementPropertyDrafts) =>
  render(<ElementPropertiesEditor elementId={elementId(id)} drafts={drafts} />);

const toAdd = () =>
  within(screen.getByRole('list', { name: 'Properties to add' }));

const listedToAdd = () =>
  toAdd()
    .getAllByRole('button')
    .map(({ textContent }) => textContent);

const addProperty = async (label: string) => {
  const user = userEvent.setup();
  await user.click(button('Add property'));
  await user.click(toAdd().getByRole('button', { name: label }));
};

const line = (label: string) =>
  screen.getByRole('button', {
    name: (name) => name.startsWith(`${label} `),
  });

const targets = (label: string) =>
  within(screen.getByRole('list', { name: label }));

const undo = () => {
  act(() => {
    dispatch(Action.Undo());
  });
};

beforeEach(() => {
  modelStore.setState(initialState(base), true);
});

describe(
  'element properties',
  () => {
    it('shows the description and the row of words alone while nothing else is recorded', () => {
      open('element-customer');

      expect(textbox('Description of Customer')).toHaveProperty(
        'value',
        'Places orders from a browser.',
      );
      expect(
        screen
          .getAllByRole('button')
          .map((word) => word.getAttribute('aria-label')),
      ).toEqual(['Add property', 'Add assumption', 'Add link', 'Add tag']);
      expect(screen.getAllByRole('textbox')).toHaveLength(1);
      expect(
        screen
          .getAllByRole('group')
          .map((group) => group.getAttribute('aria-label')),
      ).toEqual(['Add to Customer']);
      expect(screen.queryAllByRole('combobox')).toEqual([]);
    });

    it.each(offeredProperties)(
      'lists what %s can hold and has nothing recorded for',
      async (id, labels) => {
        open(id);
        await userEvent.click(button('Add property'));

        expect(listedToAdd()).toEqual(labels);
        expect(document.activeElement).toBe(
          toAdd().getByRole('button', { name: labels[0] }),
        );
      },
    );

    it('leaves a recorded property off the list, and the word off the row once everything is recorded', async () => {
      open('element-customer');
      await addProperty('Provides authentication');
      await userEvent.click(button('Add property'));
      expect(listedToAdd()).toEqual(['Out of scope']);

      await userEvent.click(toAdd().getByRole('button'));

      expect(screen.queryByRole('button', { name: 'Add property' })).toBeNull();
      await chooseFrom('Provides authentication', 'Not recorded');
      expect(document.activeElement).toBe(button('Add property'));
    });

    it('records from the keyboard, and Escape puts the list away recording nothing', async () => {
      const user = userEvent.setup();
      open('element-api');
      button('Add property').focus();
      await user.keyboard('{Enter}{ArrowDown}{Escape}');
      expect(
        screen.queryByRole('list', { name: 'Properties to add' }),
      ).toBeNull();
      expect(document.activeElement).toBe(button('Add property'));
      expect(modelStore.getState().past).toHaveLength(0);

      await user.keyboard('{Enter}{ArrowDown}{ArrowDown}{Enter}');

      expect(current('element-api')).toHaveProperty('isWebApplication', true);
      expect(document.activeElement).toBe(
        screen.getByRole('combobox', { name: 'Web application' }),
      );
    });

    it.each(flagCases)(
      'records, changes and takes out %s %s with undo and redo',
      async (id, label, field) => {
        const flag = () => screen.queryByRole('combobox', { name: label });
        open(id);
        expect(flag()).toBeNull();
        await addProperty(label);
        expect(current(id)).toHaveProperty(field, true);
        expect(flag()?.textContent).toMatch(/^Yes\b/u);
        expect(document.activeElement).toBe(flag());
        await chooseFrom(label, 'No');
        expect(current(id)).toHaveProperty(field, false);
        await chooseFrom(label, 'Not recorded');
        expect(current(id)).not.toHaveProperty(field);
        expect(flag()).toBeNull();
        expect(document.activeElement).toBe(button('Add property'));
        undo();
        expect(flag()?.textContent).toMatch(/^No\b/u);
        act(() => {
          dispatch(Action.Redo());
        });
        expect(flag()).toBeNull();
        expect(modelStore.getState().past).toHaveLength(3);
      },
    );

    it.each([
      ['element-api', 'Privilege level', 'privilegeLevel'],
      ['element-order-flow', 'Protocol', 'protocol'],
    ])(
      'distinguishes absent, empty and populated %s %s text',
      async (id, label, field) => {
        const user = userEvent.setup();
        open(id);
        expect(screen.queryByRole('textbox', { name: label })).toBeNull();
        await addProperty(label);
        expect(current(id)).toHaveProperty(field, '');
        expect(document.activeElement).toBe(textbox(label));
        await user.keyboard('custom value{Enter}');
        expect(current(id)).toHaveProperty(field, 'custom value');
        await user.tab();
        expect(modelStore.getState().past).toHaveLength(2);
        await user.click(button(`Remove ${label}`));
        expect(current(id)).not.toHaveProperty(field);
        expect(screen.queryByRole('textbox', { name: label })).toBeNull();
        expect(document.activeElement).toBe(button('Add property'));
        expect(modelStore.getState().past).toHaveLength(3);
        undo();
        expect(textbox(label)).toHaveProperty('value', 'custom value');
      },
    );

    it('leaves the list of properties one Tab stop, on the one last reached', async () => {
      const user = userEvent.setup();
      open('element-api');
      await user.click(button('Add property'));
      await user.keyboard('{ArrowDown}');

      const stops = toAdd()
        .getAllByRole('button')
        .filter(({ tabIndex }) => tabIndex === 0);
      expect(stops).toEqual([document.activeElement]);
      expect(stops[0].textContent).toBe(listedToAdd()[1]);
    });

    it.each([
      ['flag', 'element-api', 'Web application'],
      ['text', 'element-api', 'Privilege level'],
      ['relationship', 'element-order-flow', 'Crossed trust boundaries'],
      ['scope', 'element-api', 'Out of scope'],
    ])(
      'hands focus to the add word when an undo takes out the %s holding it',
      async (_, id, label) => {
        open(id);
        await addProperty(label);
        expect(document.activeElement).not.toBe(button('Add property'));

        undo();

        expect(document.activeElement).toBe(button('Add property'));
      },
    );

    it('hands focus to the add word when an undo hides the reason field holding it', async () => {
      open('element-api');
      await addProperty('Out of scope');
      act(() => {
        textbox('Reason out of scope').focus();
      });

      undo();

      expect(document.activeElement).toBe(button('Add property'));
    });

    it('leaves focus on the property reached by leaving a reason that goes once it is cleared', async () => {
      const user = userEvent.setup();
      modelStore.setState(
        initialState(
          redrawn(base, (element) =>
            element.id === 'element-api'
              ? { ...element, outOfScope: false, reasonOutOfScope: 'Hosted.' }
              : element,
          ),
        ),
        true,
      );
      open('element-api');
      await addProperty('Privilege level');
      await user.clear(textbox('Reason out of scope'));
      fireEvent.blur(textbox('Reason out of scope'), {
        relatedTarget: textbox('Privilege level'),
      });

      expect(
        screen.queryByRole('textbox', { name: 'Reason out of scope' }),
      ).toBeNull();
      expect(document.activeElement).not.toBe(button('Add property'));
    });

    it('leaves focus where it is when an undo takes out a property that does not hold it', async () => {
      const user = userEvent.setup();
      open('element-api');
      await addProperty('Web application');
      await user.click(textbox('Description of Order API'));

      undo();

      expect(document.activeElement).toBe(textbox('Description of Order API'));
    });

    it('says so where a relationship has no target to choose, and Escape closes that list alone', async () => {
      const user = userEvent.setup();
      modelStore.setState(
        initialState({
          ...base,
          elements: base.elements.filter(
            ({ kind }) => kind !== 'trust-boundary',
          ),
        }),
        true,
      );
      open('element-order-flow');
      await addProperty('Crossed trust boundaries');
      await user.keyboard('{Enter}');

      expect(screen.getByRole('dialog').textContent).toBe('No valid targets.');
      await user.keyboard('{Escape}');

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(line('Crossed trust boundaries'));
    });

    it('retains refused text through closing and selection changes, and clears it when corrected', async () => {
      const drafts: ElementPropertyDrafts = new Map();
      const user = userEvent.setup();
      const shown = open('element-api', drafts);
      await addProperty('Privilege level');
      await user.keyboard(`bad${softHyphen}{Enter}`);
      expect(textbox('Privilege level').getAttribute('aria-invalid')).toBe(
        'true',
      );
      expect(current('element-api')).toHaveProperty('privilegeLevel', '');
      shown.unmount();
      const elsewhere = open('element-db', drafts);
      elsewhere.unmount();
      open('element-api', drafts);
      expect(textbox('Privilege level')).toHaveProperty(
        'value',
        `bad${softHyphen}`,
      );
      expect(textbox('Privilege level').getAttribute('aria-invalid')).toBe(
        'true',
      );
      await user.clear(textbox('Privilege level'));
      await user.type(textbox('Privilege level'), 'user{Enter}');
      expect(current('element-api')).toHaveProperty('privilegeLevel', 'user');
      expect(textbox('Privilege level').getAttribute('aria-invalid')).toBe(
        'false',
      );
    });

    it('retains an invalid draft when leaving its field opens another, and drops it once the property is taken out', async () => {
      const drafts: ElementPropertyDrafts = new Map();
      const user = userEvent.setup();
      open('element-api', drafts);
      await addProperty('Privilege level');
      await user.keyboard(`bad${softHyphen}`);
      await user.click(button('Add property'));
      expect(listedToAdd()).not.toContain('Privilege level');
      expect(textbox('Privilege level')).toHaveProperty(
        'value',
        `bad${softHyphen}`,
      );
      expect(textbox('Privilege level').getAttribute('aria-invalid')).toBe(
        'true',
      );
      expect(current('element-api')).toHaveProperty('privilegeLevel', '');
      expect(drafts.get(elementId('element-api'))?.size).toBe(1);

      await user.click(button('Remove Privilege level'));
      expect(drafts.get(elementId('element-api'))?.size).toBe(0);
      undo();
      expect(textbox('Privilege level')).toHaveProperty('value', '');
      expect(textbox('Privilege level').getAttribute('aria-invalid')).toBe(
        'false',
      );
    });

    it.each([
      [
        'element-order-flow',
        'Crossed trust boundaries',
        'trustBoundaryIds',
        'Service perimeter',
        'element-perimeter',
        'Order API',
      ],
      [
        'element-perimeter',
        'Contained elements',
        'containedElements',
        'Order API',
        'element-api',
        'Service perimeter',
      ],
      [
        'element-perimeter',
        'Crossing flows',
        'crossingFlows',
        'Submit order',
        'element-order-flow',
        'Order API',
      ],
    ])(
      'edits %s %s from valid targets and preserves recorded empty lists',
      async (id, label, field, allowed, allowedId, excluded) => {
        const user = userEvent.setup();
        open(id);
        await addProperty(label);
        expect(current(id)).toHaveProperty(field, []);
        expect(document.activeElement).toBe(button(`${label} None`));
        await user.click(button(`${label} None`));
        expect(
          targets(label).queryByRole('button', { name: excluded }),
        ).toBeNull();
        const option = targets(label).getByRole('button', { name: allowed });
        expect(option.getAttribute('aria-pressed')).toBe('false');
        await user.click(option);
        expect(current(id)).toHaveProperty(field, [allowedId]);
        expect(option.getAttribute('aria-pressed')).toBe('true');
        expect(button(`${label} ${allowed}`)).toBeDefined();
        await user.click(option);
        expect(current(id)).toHaveProperty(field, []);
        expect(button(`${label} None`)).toBeDefined();
        expect(modelStore.getState().past).toHaveLength(3);
        await user.click(button(`Remove ${label}`));
        expect(current(id)).not.toHaveProperty(field);
        undo();
        expect(current(id)).toHaveProperty(field, []);
      },
    );

    it('names a target held twice once, and takes it out whole as one undo step', async () => {
      const [, api, db] = drawnAt(base);
      modelStore.setState(
        initialState(
          redrawn(base, (element) =>
            element.kind === 'trust-boundary' &&
            element.id === 'element-perimeter'
              ? { ...element, containedElements: [api.id, db.id, api.id] }
              : element,
          ),
        ),
        true,
      );
      const user = userEvent.setup();
      open('element-perimeter');
      await user.click(button('Contained elements Order API, Order database'));
      const option = targets('Contained elements').getByRole('button', {
        name: 'Order API',
      });
      await user.click(option);
      expect(current('element-perimeter')).toHaveProperty('containedElements', [
        db.id,
      ]);
      expect(modelStore.getState().past).toHaveLength(1);

      await user.click(option);

      expect(current('element-perimeter')).toHaveProperty('containedElements', [
        db.id,
        api.id,
      ]);
    });

    it('offers a flow left unlabelled among the crossing flows by its ends', async () => {
      act(() => {
        dispatch(
          Action.RenameElement({
            elementId: elementId('element-order-flow'),
            name: '',
          }),
        );
      });
      open('element-perimeter');
      await addProperty('Crossing flows');
      await userEvent.click(line('Crossing flows'));
      expect(
        targets('Crossing flows').getByRole('button', {
          name: 'Flow from Customer to a free point',
        }),
      ).toBeDefined();
    });

    it('offers an element of another diagram among the contained elements, naming that diagram beside it', async () => {
      modelStore.setState(
        { ...initialState(sharedModel), activeDiagram: diagramId('overview') },
        true,
      );
      open('payments-zone');
      await userEvent.click(line('Contained elements'));
      expect(
        targets('Contained elements').getByRole('button', {
          name: 'Fraud check Payments',
        }),
      ).toBeDefined();
      expect(
        targets('Contained elements').getByRole('button', { name: 'Web app' }),
      ).toBeDefined();
    });

    it('distinguishes same-named relationship targets by ID', async () => {
      const duplicate = {
        ...drawnAt(base)[1],
        id: elementId('element-duplicate'),
      };
      modelStore.setState(initialState(drawnOnto(base, [duplicate])), true);
      const user = userEvent.setup();
      open('element-perimeter');
      await addProperty('Contained elements');
      await user.click(line('Contained elements'));
      expect(
        targets('Contained elements').getByRole('button', {
          name: 'Order API (element-api)',
        }),
      ).toBeDefined();
      await user.click(
        targets('Contained elements').getByRole('button', {
          name: 'Order API (element-duplicate)',
        }),
      );
      expect(current('element-perimeter')).toHaveProperty('containedElements', [
        'element-duplicate',
      ]);
      expect(
        button('Contained elements Order API (element-duplicate)'),
      ).toBeDefined();
    });

    it('keeps final labels distinct when names imitate ID suffixes and numbered labels', async () => {
      const queue = { ...drawnAt(base)[1], name: 'Queue' };
      const added = [
        { ...queue, id: elementId('element-duplicate') },
        {
          ...queue,
          id: elementId('element-lookalike'),
          name: 'Queue (element-api)',
        },
        {
          ...queue,
          id: elementId('element-prefixed'),
          name: '2: Queue (element-api)',
        },
      ];
      modelStore.setState(
        initialState(
          drawnOnto(
            redrawn(base, (element) =>
              element.id === queue.id ? queue : element,
            ),
            added,
          ),
        ),
        true,
      );
      const user = userEvent.setup();
      open('element-perimeter');
      await addProperty('Contained elements');
      await user.click(line('Contained elements'));
      const options = targets('Contained elements').getAllByRole('button');
      expect(new Set(options.map((option) => option.textContent)).size).toBe(
        options.length,
      );
      await user.click(
        targets('Contained elements').getByRole('button', {
          name: '2: Queue (element-api)',
        }),
      );
      await user.click(
        targets('Contained elements').getByRole('button', {
          name: '8: Queue (element-api)',
        }),
      );
      expect(current('element-perimeter')).toHaveProperty('containedElements', [
        'element-api',
        'element-lookalike',
      ]);
    });

    it('keeps keyboard focus on a target as it goes in and out, on the line once its list closes, and on the add word once the property is taken out', async () => {
      const user = userEvent.setup();
      open('element-order-flow');
      await addProperty('Crossed trust boundaries');
      await user.keyboard('{Enter}{ArrowDown}{Enter}');
      expect(current('element-order-flow')).toHaveProperty('trustBoundaryIds', [
        'element-billing-zone',
      ]);
      const option = targets('Crossed trust boundaries').getByRole('button', {
        name: 'Billing zone',
      });
      expect(document.activeElement).toBe(option);
      await user.keyboard('{Enter}');
      expect(current('element-order-flow')).toHaveProperty(
        'trustBoundaryIds',
        [],
      );
      expect(document.activeElement).toBe(option);
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(document.activeElement).toBe(line('Crossed trust boundaries'));
      });
      await user.tab();
      expect(document.activeElement).toBe(
        button('Remove Crossed trust boundaries'),
      );
      await user.keyboard('{Enter}');
      expect(document.activeElement).toBe(button('Add property'));
    });

    describe.each(locales)('in %s', (locale) => {
      const t = inLocale(locale);

      withLanguage(locale);

      it.each(clearedByButton)(
        'records %s %s from the list and names its row and its removal',
        async (id, fact, names) => {
          const [row, removal] = names[locale];
          const user = userEvent.setup();
          open(id);
          await user.click(button(t('panel.add-property')));
          await user.click(
            within(
              screen.getByRole('list', { name: t('panel.properties-to-add') }),
            ).getByRole('button', { name: t(`fields.${fact}`) }),
          );
          const focused = document.activeElement;
          expect([
            ...screen.queryAllByRole('button', { name: row }),
            ...screen.queryAllByRole('textbox', { name: row }),
          ]).toEqual([focused]);
          expect(button(removal)).toBeDefined();
        },
      );
    });
  },
  editorTimeout,
);
