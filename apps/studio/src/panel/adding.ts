/**
 * A group whose adding is asked for elsewhere: whether its field to add with
 * is open, what closes it, and where focus goes once the group has nothing
 * left to hold it.
 */
export type Adding = {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly home: () => void;
};
