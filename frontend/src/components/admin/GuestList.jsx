import { useState, useRef, useEffect } from 'react';
import useRole from '../../hooks/useRole';
import EditableFieldset from './EditableFieldset';
import {
  Users, Send, Heart, Edit, Trash2, RotateCcw, MessageCircle, Mail, CopyCheck, ArrowUp, ArrowDown, ArrowUpDown, Check, AlertCircle, Loader2,
} from 'lucide-react';
import AdminListPanel from './AdminListPanel';
import AdminPagination from './AdminPagination';
import AdminModal from './AdminModal';
import EmptyState from './EmptyState';
import Button from '../Button';
import { confirmAction } from '../../utils/feedback';
import { thankedLabel } from '../../utils/thankYouMessage';
import { RSVP_STATUSES, RSVP_ORDER, rsvpStatus, isInviteSent } from '../../utils/rsvp';

const RESET_RSVP = { rsvp_status: 'pending', rsvp_message: null, dietary_notes: null };

// Lets admins record RSVPs received verbally (call, in person, etc.).
function RsvpStatusSelect({ guest, onUpdateGuest }) {
  const status = guest.rsvp_status || 'pending';
  const handleChange = async (e) => {
    const next = e.target.value;
    if (next === status) return;
    if (!await confirmAction(`Mark ${guest.name} as ${RSVP_STATUSES[next].label.toLowerCase()}?`)) return;
    onUpdateGuest(guest, next === 'pending' ? RESET_RSVP : { rsvp_status: next });
  };
  const { canEdit } = useRole();
  return (
    <select
      value={status}
      onChange={handleChange}
      disabled={!canEdit}
      title="Set RSVP status manually"
      aria-label={`RSVP status for ${guest.name}`}
      className={`px-2 py-1 rounded-full border text-[10px] font-bold uppercase tracking-wider cursor-pointer disabled:cursor-default disabled:appearance-none focus:outline-none focus:ring-2 focus:ring-[#A67B5B] ${rsvpStatus(status).badge}`}
    >
      {RSVP_ORDER.map((id) => <option key={id} value={id}>{RSVP_STATUSES[id].label}</option>)}
    </select>
  );
}

/** Thank (after the wedding) / invite / edit / reset / delete — shared by the table rows and mobile cards. */
function GuestActions({ guest, onInviteRequest, onThankRequest, onEdit, onUpdateGuest, onDelete }) {
  const resetRsvp = async () => {
    if (await confirmAction(`Reset RSVP status for ${guest.name}?`)) onUpdateGuest(guest, RESET_RSVP);
  };
  return (
    <div className="flex justify-end gap-1">
      {onThankRequest && (
        <Button
          edit
          size="icon-sm"
          icon={Heart}
          onClick={() => onThankRequest(guest)}
          className={guest.thank_you_sent_at ? 'text-rose-600 [&_svg]:fill-current' : ''}
          title={guest.thank_you_sent_at ? `${thankedLabel(guest)} — send again` : 'Say thank you'}
          aria-label={`Thank-you for ${guest.name}`}
        />
      )}
      <Button edit size="icon-sm" icon={Send} onClick={() => onInviteRequest(guest)} title={isInviteSent(guest) ? 'Invitation sent — manage' : 'Send invitation'} aria-label={`Invitation for ${guest.name}`} />
      {onEdit && (
        <Button edit size="icon-sm" icon={Edit} onClick={() => onEdit(guest)} title="Edit" aria-label={`Edit ${guest.name}`} />
      )}
      <Button edit size="icon-sm" icon={RotateCcw} onClick={resetRsvp} title="Reset RSVP" aria-label={`Reset RSVP for ${guest.name}`} />
      {onDelete && (
        <Button edit size="icon-sm" variant="danger" icon={Trash2} onClick={() => onDelete(guest.id)} title="Delete" aria-label={`Delete ${guest.name}`} />
      )}
    </div>
  );
}

function DuplicateBadge({ guest, onReview, compact = false }) {
  return (
    <button
      type="button"
      onClick={() => onReview?.(guest)}
      className={compact
        ? 'p-0.5 rounded text-amber-700 bg-amber-100 hover:bg-amber-200'
        : 'inline-flex items-center gap-1 px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[10px] uppercase font-bold rounded whitespace-nowrap hover:bg-amber-200'}
      title="This guest may be listed more than once — review & merge"
      aria-label={`Review possible duplicate of ${guest.name}`}
    >
      <CopyCheck className={compact ? 'w-3.5 h-3.5' : 'w-3 h-3'} />
      {!compact && 'Duplicate?'}
    </button>
  );
}

function ContactLines({ guest }) {
  if (!guest.email && !guest.phone) return <span className="text-xs text-stone-500 italic">No contact info</span>;
  return (
    <div className="space-y-1 text-xs">
      {guest.email && <div className="flex items-center gap-1.5 text-stone-600"><Mail className="w-3 h-3 text-stone-400" aria-hidden="true" />{guest.email}</div>}
      {guest.phone && <div className="flex items-center gap-1.5 text-stone-700 font-medium"><MessageCircle className="w-3 h-3 text-green-600" aria-hidden="true" />{guest.phone}</div>}
    </div>
  );
}

/** Column header that sorts the list (aria-sort for screen readers). */
function SortHeader({ label, sortKey, sort, onSort, className = '' }) {
  if (!sortKey || !onSort) return <th scope="col" className={className}>{label}</th>;
  const active = sort?.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" className={className} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(sortKey)} className={`inline-flex items-center gap-1 uppercase tracking-wider hover:text-[#A67B5B] ${active ? 'text-[#8B5E3C]' : ''}`}>
        {label}
        <Icon className={`w-3 h-3 ${active ? '' : 'opacity-40'}`} aria-hidden="true" />
      </button>
    </th>
  );
}

/** Per-cell save state for the spreadsheet: saving → saved ✓ / error !. */
function useCellStatus(onInlineSave) {
  const [status, setStatus] = useState({});
  const timers = useRef({});
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  const save = async (guest, field, value) => {
    const key = `${guest.id}:${field}`;
    setStatus((s) => ({ ...s, [key]: 'saving' }));
    try {
      const result = await onInlineSave(guest, field, value);
      setStatus((s) => ({ ...s, [key]: result === 'unchanged' ? undefined : 'saved' }));
      clearTimeout(timers.current[key]);
      timers.current[key] = setTimeout(() => setStatus((s) => ({ ...s, [key]: undefined })), 1800);
    } catch {
      setStatus((s) => ({ ...s, [key]: 'error' }));
    }
  };
  return [status, save];
}

function CellStatus({ state }) {
  if (!state) return null;
  const map = {
    saving: { Icon: Loader2, className: 'text-stone-400 animate-spin', label: 'Saving' },
    saved: { Icon: Check, className: 'text-green-600', label: 'Saved' },
    error: { Icon: AlertCircle, className: 'text-red-600', label: 'Not saved — edit again to retry' },
  }[state];
  return (
    <span className="absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" title={map.label} role="status" aria-label={map.label}>
      <map.Icon className={`w-3.5 h-3.5 ${map.className}`} />
    </span>
  );
}

const cellInput = 'w-full h-10 px-3 pr-6 bg-transparent outline-none focus:bg-white focus:ring-inset focus:ring-2 focus:ring-[#A67B5B]/50 transition-all text-stone-700';

/** Spreadsheet columns — headers, rows and quick-add rows all come from this. */
const SHEET_COLUMNS = [
  { key: 'name', label: 'Name', input: 'text', quickAdd: true, className: 'font-medium text-stone-800' },
  { key: 'email', label: 'Email', input: 'email', quickAdd: true },
  { key: 'phone', label: 'Phone', input: 'text', quickAdd: true },
  { key: 'group', label: 'Group', input: 'text' },
  { key: 'invitation_via', label: 'Invitation Via', input: 'select', options: [['whatsapp', 'WhatsApp'], ['email', 'Email']], fallback: 'whatsapp' },
  { key: 'plus_ones_allowed', label: 'Extra Plus Ones', input: 'number', fallback: 0, className: 'font-mono' },
  { key: 'unique_code', label: 'RSVP Code', render: (g) => <span className="font-mono text-xs text-stone-600">{g.unique_code || '—'}</span> },
  { key: 'invite', label: 'Invite', render: (g, p) => <GuestActions guest={g} onInviteRequest={p.onInviteRequest} onThankRequest={p.onThankRequest} onUpdateGuest={p.onUpdateGuest} /> },
  { key: 'rsvp_status', label: 'RSVP Status', render: (g, p) => <RsvpStatusSelect guest={g} onUpdateGuest={p.onUpdateGuest} /> },
  { key: 'rsvp_message', label: 'Message', input: 'text' },
  { key: 'dietary_notes', label: 'Dietary', input: 'text' },
];

const columnLetter = (i) => String.fromCharCode(65 + i);

function SheetCell({ column, guest, cellStatus, onSave, props }) {
  if (column.render) return <td className="px-3 py-2 border-r border-stone-200">{column.render(guest, props)}</td>;
  const state = cellStatus[`${guest.id}:${column.key}`];
  const value = guest[column.key] ?? column.fallback ?? '';
  const common = {
    'aria-label': `${column.label} for ${guest.name}`,
    className: `${cellInput} ${column.className || ''} ${state === 'error' ? 'ring-2 ring-inset ring-red-300' : ''}`,
  };
  return (
    <td className="p-0 border-r border-stone-200 relative">
      {column.input === 'select' ? (
        <select {...common} value={value} onChange={(e) => onSave(guest, column.key, e.target.value)} className={`${common.className} appearance-none`}>
          {column.options.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      ) : (
        <input
          {...common}
          type={column.input}
          min={column.input === 'number' ? 0 : undefined}
          defaultValue={value}
          placeholder={column.label}
          onBlur={(e) => onSave(guest, column.key, e.target.value)}
        />
      )}
      <CellStatus state={state} />
    </td>
  );
}

function SpreadsheetView({ props, cellStatus, saveCell }) {
  const { pagedGuests, selectedIds, onToggleSelect, onInlineCreate, duplicateIds, onReviewDuplicates } = props;
  const headCell = 'px-3 py-3 text-left font-mono font-semibold text-stone-600 uppercase tracking-wider border-r border-stone-200 bg-stone-100 whitespace-nowrap';
  return (
    <table className="w-full text-sm border-collapse">
      <thead className="sticky top-0 bg-stone-50 z-10 shadow-sm">
        <tr>
          <th scope="col" className="px-2 py-3 w-10 border-r border-stone-200 bg-stone-100"><span className="sr-only">Select</span></th>
          <th scope="col" className="px-2 py-3 w-12 text-center font-mono text-stone-500 border-r border-stone-200 bg-stone-100">#</th>
          {SHEET_COLUMNS.map((c, i) => <th key={c.key} scope="col" className={headCell}>{columnLetter(i)} - {c.label}</th>)}
        </tr>
      </thead>
      <tbody className="divide-y divide-stone-200">
        {pagedGuests.map((guest, index) => (
          <tr key={guest.id} className={`hover:bg-[#A67B5B]/5 ${selectedIds.includes(guest.id) ? 'bg-[#A67B5B]/10' : ''}`}>
            <td className="px-2 py-2 text-center border-r border-stone-200">
              <input type="checkbox" aria-label={`Select ${guest.name}`} className="w-3.5 h-3.5 rounded border-stone-300 text-[#A67B5B] focus:ring-[#A67B5B]" checked={selectedIds.includes(guest.id)} onChange={() => onToggleSelect(guest.id)} />
            </td>
            <td className="px-2 py-2 text-center text-stone-500 bg-stone-50 border-r border-stone-200 select-none relative">
              {index + 1}
              {duplicateIds?.has(guest.id) && <span className="absolute -right-1 top-1"><DuplicateBadge guest={guest} onReview={onReviewDuplicates} compact /></span>}
            </td>
            {SHEET_COLUMNS.map((c) => <SheetCell key={c.key} column={c} guest={guest} cellStatus={cellStatus} onSave={saveCell} props={props} />)}
          </tr>
        ))}

        {/* Empty rows for quick adding (not offered once the guest limit is reached) */}
        {onInlineCreate && [...Array(5)].map((_, index) => (
          <tr key={`empty-${index}`} className="hover:bg-green-50/30">
            <td className="border-r border-stone-200 bg-stone-50" />
            <td className="px-2 py-2 text-center text-stone-400 bg-stone-50 border-r border-stone-200 select-none text-xs italic">New</td>
            {SHEET_COLUMNS.map((c) => (c.quickAdd ? (
              <td key={c.key} className="p-0 border-r border-stone-200">
                <input
                  type={c.input}
                  aria-label={`New guest ${c.label.toLowerCase()}`}
                  onBlur={(e) => {
                    if (e.target.value.trim()) {
                      onInlineCreate(index, c.key, e.target.value);
                      e.target.value = '';
                    }
                  }}
                  className={`${cellInput} placeholder-stone-400`}
                  placeholder={c.key === 'name' ? '+ Add name…' : `${c.label}…`}
                />
              </td>
            ) : <td key={c.key} className="border-r border-stone-200 bg-stone-50/50" />))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function GuestName({ guest, onReviewDuplicates, duplicate, onOpen }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onOpen(guest)} className="text-left font-medium text-stone-800 hover:text-[#8B5E3C] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A67B5B] rounded">{guest.name}</button>
        {guest.parent_guest_id && <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 text-[10px] uppercase font-bold rounded">Plus One</span>}
        {duplicate && <DuplicateBadge guest={guest} onReview={onReviewDuplicates} />}
      </div>
      <div className="text-[10px] font-mono text-stone-500 mt-0.5 uppercase tracking-wider">Code: {guest.unique_code || '—'}</div>
      {guest.parent_guest_id && guest.parent_guest && <div className="text-[10px] text-stone-500 italic">Guest of: {guest.parent_guest.name}</div>}
    </>
  );
}

const plusOnesText = (guest) => (guest.plus_ones?.length ? guest.plus_ones.map((po) => po.name).join(', ') : null);

/** How a guest can be reached, as icons (the address or number on hover). */
function ContactIcons({ guest }) {
  if (!guest.email && !guest.phone) {
    return <span className="text-stone-400" role="img" title="No contact info" aria-label="No contact info">—</span>;
  }
  return (
    <span className="inline-flex items-center gap-2">
      {guest.email && <Mail className="w-4 h-4 text-stone-500" role="img" aria-label={`Email: ${guest.email}`}><title>{guest.email}</title></Mail>}
      {guest.phone && <MessageCircle className="w-4 h-4 text-green-600" role="img" aria-label={`Phone: ${guest.phone}`}><title>{guest.phone}</title></MessageCircle>}
    </span>
  );
}

/** Clicks on these don't open the guest's details. */
const fromControl = (e) => Boolean(e.target.closest('button, a, input, select, label, [data-no-open]'));

/** Compact list: name, contact icons and actions; everything else is in the guest's details. */
function TableView({ props, onOpen }) {
  const { filteredGuests, pagedGuests, selectedIds, onToggleSelect, onToggleSelectAll, duplicateIds, onReviewDuplicates, sort, onSort } = props;
  const th = 'px-3 py-2 text-left text-[10px] font-semibold text-stone-600 uppercase tracking-wider';
  return (
    <table className="w-full hidden md:table text-sm">
      <thead className="sticky top-0 z-10 bg-stone-50 shadow-[inset_0_-1px_0_rgb(245_245_244)]">
        <tr>
          <th scope="col" className="px-3 py-2 w-8 text-left">
            <input type="checkbox" aria-label="Select all guests in this list" className="w-4 h-4 rounded border-stone-300 text-[#A67B5B] focus:ring-[#A67B5B]" checked={selectedIds.length === filteredGuests.length && filteredGuests.length > 0} onChange={onToggleSelectAll} />
          </th>
          <SortHeader label="Name" sortKey="name" sort={sort} onSort={onSort} className={th} />
          <SortHeader label="Contact" className={`${th} w-24`} />
          <th scope="col" className={`${th} text-right`}>Actions</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-stone-100">
        {pagedGuests.map((guest) => (
          <tr
            key={guest.id}
            onClick={(e) => { if (!fromControl(e)) onOpen(guest); }}
            className={`cursor-pointer hover:bg-stone-50/70 ${selectedIds.includes(guest.id) ? 'bg-stone-50' : ''}`}
          >
            <td className="px-3 py-2" data-no-open>
              <input type="checkbox" aria-label={`Select ${guest.name}`} className="w-4 h-4 rounded border-stone-300 text-[#A67B5B] focus:ring-[#A67B5B]" checked={selectedIds.includes(guest.id)} onChange={() => onToggleSelect(guest.id)} />
            </td>
            <td className="px-3 py-2 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" onClick={() => onOpen(guest)} className="text-left font-medium text-stone-800 hover:text-[#8B5E3C] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A67B5B] rounded">
                  {guest.name}
                </button>
                {guest.parent_guest_id && <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 text-[10px] uppercase font-bold rounded">Plus One</span>}
                {duplicateIds?.has(guest.id) && <DuplicateBadge guest={guest} onReview={onReviewDuplicates} compact />}
              </div>
            </td>
            <td className="px-3 py-2"><ContactIcons guest={guest} /></td>
            <td className="px-3 py-2"><GuestActions guest={guest} {...props} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One label and value in the guest's details. */
function Detail({ label, children }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-600">{label}</div>
      <div className="mt-0.5 text-sm text-stone-800 break-words">{children}</div>
    </div>
  );
}

/** Everything about one guest, opened by clicking them in the list. */
function GuestDetails({ guest, props, onClose }) {
  if (!guest) return null;
  const invite = isInviteSent(guest)
    ? `Sent${guest.invitation?.sent_at ? ` ${new Date(guest.invitation.sent_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}${guest.invitation_via ? ` · ${guest.invitation_via === 'email' ? 'Email' : 'WhatsApp'}` : ''}`
    : 'Not sent yet';
  const none = <span className="text-stone-400">—</span>;
  return (
    <AdminModal isOpen onClose={onClose} title={guest.name} size="lg">
      <div className="max-h-[60vh] overflow-y-auto -mx-1 px-1 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <RsvpStatusSelect guest={guest} onUpdateGuest={props.onUpdateGuest} />
          {guest.parent_guest_id && <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 text-[10px] uppercase font-bold rounded">Plus One{guest.parent_guest ? ` of ${guest.parent_guest.name}` : ''}</span>}
          {props.duplicateIds?.has(guest.id) && <DuplicateBadge guest={guest} onReview={props.onReviewDuplicates} />}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Detail label="Email">{guest.email ? <a href={`mailto:${guest.email}`} className="text-[#8B5E3C] hover:underline">{guest.email}</a> : none}</Detail>
          <Detail label="Phone">{guest.phone || none}</Detail>
          <Detail label="RSVP code">{guest.unique_code ? <span className="font-mono">{guest.unique_code}</span> : none}</Detail>
          <Detail label="Group">{guest.group || none}</Detail>
          <Detail label="Invitation">{invite}</Detail>
          <Detail label="Plus ones">{plusOnesText(guest) || `None${guest.plus_ones_allowed ? ` (${guest.plus_ones_allowed} allowed)` : ''}`}</Detail>
          <Detail label="Checked in">{guest.checked_in_at ? new Date(guest.checked_in_at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Not yet'}</Detail>
          <Detail label="Thank-you">{thankedLabel(guest) || 'Not thanked yet'}</Detail>
        </div>
        {guest.rsvp_message && <Detail label="Message"><span className="italic">“{guest.rsvp_message}”</span></Detail>}
        {guest.dietary_notes && <Detail label="Dietary">{guest.dietary_notes}</Detail>}
        {guest.personal_message && <Detail label="Personal note">{guest.personal_message}</Detail>}
      </div>
      <div className="mt-5 pt-4 border-t border-stone-100">
        {/* Actions that open their own window close this one first. */}
        <GuestActions
          guest={guest}
          {...props}
          onInviteRequest={(g) => { onClose(); props.onInviteRequest(g); }}
          onThankRequest={props.onThankRequest && ((g) => { onClose(); props.onThankRequest(g); })}
          onEdit={props.onEdit && ((g) => { onClose(); props.onEdit(g); })}
          onDelete={props.onDelete && ((id) => { onClose(); props.onDelete(id); })}
        />
      </div>
    </AdminModal>
  );
}

/** Small screens: one card per guest instead of a sideways-scrolling table. */
function CardView({ props, onOpen }) {
  const { pagedGuests, selectedIds, onToggleSelect, duplicateIds, onReviewDuplicates } = props;
  return (
    <ul className="md:hidden divide-y divide-stone-100">
      {pagedGuests.map((guest) => (
        <li key={guest.id} className={`p-4 ${selectedIds.includes(guest.id) ? 'bg-stone-50' : ''}`}>
          <div className="flex items-start gap-3">
            <input type="checkbox" aria-label={`Select ${guest.name}`} className="mt-1 w-4 h-4 rounded border-stone-300 text-[#A67B5B] focus:ring-[#A67B5B]" checked={selectedIds.includes(guest.id)} onChange={() => onToggleSelect(guest.id)} />
            <div className="flex-1 min-w-0 space-y-2">
              <GuestName guest={guest} duplicate={duplicateIds?.has(guest.id)} onReviewDuplicates={onReviewDuplicates} onOpen={onOpen} />
              <ContactLines guest={guest} />
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
                {guest.group && <span className="px-2 py-0.5 rounded-full bg-stone-100 font-semibold">{guest.group}</span>}
                {plusOnesText(guest) && <span>+{guest.plus_ones.length}: {plusOnesText(guest)}</span>}
              </div>
              <div className="flex items-center justify-between gap-2">
                <RsvpStatusSelect guest={guest} onUpdateGuest={props.onUpdateGuest} />
                <GuestActions guest={guest} {...props} />
              </div>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function GuestList(props) {
  const { guestsLoading, filteredGuests, viewMode, searchQuery, currentPage, itemsPerPage, onSetItemsPerPage, onSetCurrentPage, onInlineSave } = props;
  const [cellStatus, saveCell] = useCellStatus(onInlineSave);
  // The open guest is looked up by id, so the dialog shows their latest data.
  const [openId, setOpenId] = useState(null);
  const lastOpen = useRef(null);
  // Still shown if a change (e.g. its RSVP) moves the guest out of the current filter.
  const openGuest = openId ? (filteredGuests.find((g) => g.id === openId) || (lastOpen.current?.id === openId ? lastOpen.current : null)) : null;
  useEffect(() => { if (openGuest) lastOpen.current = openGuest; }, [openGuest]);
  const open = (guest) => setOpenId(guest.id);

  return (
    <AdminListPanel
      bodyClassName={viewMode === 'spreadsheet' ? 'max-h-[70vh] overflow-y-auto fit:max-h-none' : ''}
      footer={!guestsLoading && filteredGuests.length > 0 && (
        <AdminPagination
          currentPage={currentPage}
          pageSize={itemsPerPage}
          totalItems={filteredGuests.length}
          onPageChange={onSetCurrentPage}
          pageSizeOptions={[15, 25, 50, 100]}
          onPageSizeChange={onSetItemsPerPage}
        />
      )}
    >
      {guestsLoading ? (
        <EmptyState loading rows={8} />
      ) : filteredGuests.length === 0 ? (
        <EmptyState icon={Users} message="No guests match these filters" searchQuery={searchQuery} action={props.onAdd && { label: 'Add a guest', onClick: props.onAdd }} />
      ) : viewMode === 'spreadsheet' ? (
        <EditableFieldset><SpreadsheetView props={props} cellStatus={cellStatus} saveCell={saveCell} /></EditableFieldset>
      ) : (
        <>
          <TableView props={props} onOpen={open} />
          <CardView props={props} onOpen={open} />
        </>
      )}
      <GuestDetails
        guest={openGuest}
        props={{
          ...props,
          // Keep the change on the copy the dialog falls back to once the guest leaves the filter.
          onUpdateGuest: (guest, patch) => { lastOpen.current = { ...guest, ...patch }; return props.onUpdateGuest(guest, patch); },
        }}
        onClose={() => setOpenId(null)}
      />
    </AdminListPanel>
  );
}
