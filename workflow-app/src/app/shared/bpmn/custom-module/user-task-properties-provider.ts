import { is, getBusinessObject } from 'bpmn-js/lib/util/ModelUtil';
import { useService } from 'bpmn-js-properties-panel';
import {
  ListGroup,
  SelectEntry,
  ToggleSwitchEntry,
  isSelectEntryEdited,
  isTextFieldEntryEdited,
} from '@bpmn-io/properties-panel';

import { html } from 'htm/preact';

import { registeredTaskKinds } from '../../../core/workflow';
import {
  getListenersFromRegistry,
  getMicroservicesFromRegistry,
  searchGroupsFromRegistry,
  searchUsersFromRegistry,
} from './workflow-registry';

/**
 * Properties provider custom per gli UserTask (porting di CustomPropertiesProvider
 * + CustomEntriesUserTask del bpmnCustomModule), su @bpmn-io/properties-panel@3.
 *
 * Aggiunge due gruppi sullo UserTask:
 *  - "Assegnazione": assignee, candidateUsers, candidateGroups + toggle Notifica
 *    (gestisce il camunda:TaskListener NotifyAssignedObservers letto dal renderer);
 *  - "Listener": lista di camunda:TaskListener/ExecutionListener, ognuno con
 *    evento e classe editabili, aggiungibili/rimovibili (porting di ExtensionListener).
 */
const PRIORITY = 500;

const NOTIFICATION_CLASS =
  'com.example.workflow.delegates.NotifyAssignedObservers';

const TASK_EVENTS = ['create', 'assignment', 'complete', 'delete', 'update'];
const EXECUTION_EVENTS = ['start', 'end'];

export default class UserTaskPropertiesProvider {
  static $inject = ['propertiesPanel', 'translate', 'injector'];

  constructor(
    propertiesPanel: any,
    private _translate: any,
    private _injector: any,
  ) {
    propertiesPanel.registerProvider(PRIORITY, this);
  }

  getGroups(element: any) {
    return (groups: any[]) => {
      if (is(element, 'bpmn:UserTask')) {
        const at = Math.max(groups.length - 1, 0);
        groups.splice(
          at,
          0,
          assignmentGroup(element),
          executionGroup(element),
          formGroup(element, this._injector, this._translate),
          listenersGroup(element, this._injector, this._translate),
        );
      }
      return groups;
    };
  }
}

// ============================ gruppo Assegnazione ============================

function assignmentGroup(element: any) {
  return {
    id: 'assignment',
    label: 'Assegnazione',
    entries: [
      { id: 'assignee', element, component: AssigneeEntry, isEdited: isTextFieldEntryEdited },
      { id: 'candidateUsers', element, component: CandidateUsersEntry, isEdited: isTextFieldEntryEdited },
      { id: 'candidateGroups', element, component: CandidateGroupsEntry, isEdited: isTextFieldEntryEdited },
      { id: 'notification', element, component: NotificationEntry },
    ],
  };
}

/** Assegnatario: valore singolo con autocomplete utenti. */
function AssigneeEntry(props: any) {
  const { element, id } = props;
  const modeling = useService('modeling');
  const translate = useService('translate');
  const current = (getBusinessObject(element).assignee as string) || '';
  const listId = `wf-ac-${element.id}-${id}`;

  const populate = (e: any) =>
    fillDatalist(listId, searchUsersFromRegistry(String(e.target.value || '')).then(toUsernames));

  const commit = (e: any) => {
    const value = String(e.target.value || '').trim();
    modeling.updateProperties(element, { assignee: value || undefined });
  };

  return html`<div class="bio-properties-panel-entry" data-entry-id=${id}>
    <div class="bio-properties-panel-label">${translate('Assegnatario')}</div>
    <input
      class="bio-properties-panel-input"
      type="text"
      list=${listId}
      value=${current}
      placeholder=${translate('Cerca utente…')}
      onfocus=${populate}
      oninput=${populate}
      onchange=${commit}
    />
    <datalist id=${listId}></datalist>
  </div>`;
}

/** Utenti candidati: lista con rimozione + aggiunta con autocomplete. */
function CandidateUsersEntry(props: any) {
  return candidateListEntry(props, {
    label: 'Utenti candidati',
    field: 'candidateUsers',
    placeholder: 'Cerca utente…',
    search: (q: string) => searchUsersFromRegistry(q).then(toUsernames),
  });
}

/** Gruppi candidati: lista con rimozione + aggiunta con autocomplete (um/role). */
function CandidateGroupsEntry(props: any) {
  return candidateListEntry(props, {
    label: 'Gruppi candidati',
    field: 'candidateGroups',
    placeholder: 'Cerca gruppo/ruolo…',
    search: (q: string) => searchGroupsFromRegistry(q),
  });
}

/**
 * Porting di ExtensionCU/ExtensionCG: elenco dei valori correnti (csv), ognuno
 * con un bottone di rimozione, più un input con datalist per aggiungerne.
 * Niente hook preact: solo markup `html` + manipolazione DOM.
 */
function candidateListEntry(
  props: any,
  opts: {
    label: string;
    field: string;
    placeholder: string;
    search: (query: string) => Promise<string[]>;
  },
) {
  const { element, id } = props;
  const modeling = useService('modeling');
  const translate = useService('translate');

  const raw = (getBusinessObject(element)[opts.field] as string) || '';
  const items = raw.split(',').map((s) => s.trim()).filter(Boolean);
  const listId = `wf-ac-${element.id}-${id}`;

  const save = (list: string[]) =>
    modeling.updateProperties(element, {
      [opts.field]: list.length ? list.join(', ') : undefined,
    });

  const remove = (value: string) => (e: any) => {
    e.preventDefault();
    e.stopPropagation();
    save(items.filter((v) => v !== value));
  };

  const populate = (e: any) =>
    fillDatalist(listId, opts.search(String(e.target.value || '')));

  const add = (e: any) => {
    const value = String(e.target.value || '').trim();
    if (!value) return;
    if (!items.includes(value)) save([...items, value]);
    e.target.value = '';
  };

  const row = (value: string) => html`<div
    style="display:flex;align-items:center;gap:6px;margin-bottom:4px"
  >
    <span class="bio-properties-panel-label" style="flex:1">${value}</span>
    <button
      type="button"
      title=${translate('Rimuovi')}
      onclick=${remove(value)}
      style="border:none;background:transparent;cursor:pointer;padding:0 4px;line-height:1;color:#c62828;font-size:15px"
    >
      ✕
    </button>
  </div>`;

  return html`<div class="bio-properties-panel-entry" data-entry-id=${id}>
    <div class="bio-properties-panel-label">${translate(opts.label)}</div>
    ${items.length
      ? items.map(row)
      : html`<div class="bio-properties-panel-description">${translate('Nessuno')}</div>`}
    <input
      class="bio-properties-panel-input"
      type="text"
      list=${listId}
      value=""
      placeholder=${translate(opts.placeholder)}
      onfocus=${populate}
      oninput=${populate}
      onchange=${add}
    />
    <datalist id=${listId}></datalist>
  </div>`;
}

/** Riempie un <datalist> con i risultati (async) della ricerca. */
function fillDatalist(listId: string, results: Promise<string[]>): void {
  results.then((values) => {
    const dl = document.getElementById(listId);
    if (dl) {
      dl.innerHTML = values.map((v) => `<option value="${v}"></option>`).join('');
    }
  });
}

function toUsernames(users: { username: string }[]): string[] {
  return users.map((u) => u.username);
}

function NotificationEntry(props: any) {
  const { element, id } = props;
  const modeling = useService('modeling');
  const moddle = useService('moddle');
  const translate = useService('translate');
  const getValue = () => hasNotification(getExtensionElements(element));
  const setValue = (value: boolean) =>
    modeling.updateProperties(element, {
      extensionElements: setNotification(moddle, element, value),
    });
  return ToggleSwitchEntry({ element, id, label: translate('Notifica osservatori'), getValue, setValue });
}

// ============================= gruppo Esecuzione =============================

function executionGroup(element: any) {
  return {
    id: 'execution',
    label: 'Esecuzione',
    entries: [
      { id: 'typeOf', element, component: TypeOfEntry, isEdited: isSelectEntryEdited },
      { id: 'microservice', element, component: MicroserviceEntry, isEdited: isSelectEntryEdited },
    ],
  };
}

function TypeOfEntry(props: any) {
  const { element, id } = props;
  const modeling = useService('modeling');
  const translate = useService('translate');
  const getValue = () => getBusinessObject(element).typeOf || '';
  const setValue = (value: string) =>
    modeling.updateProperties(element, { typeOf: value || undefined });
  const getOptions = () => {
    // I kind disponibili sono gli handler registrati (di test o dell'ospite).
    const kinds = registeredTaskKinds();
    const base = kinds.length ? kinds : ['manual', 'test-vars', 'select-patient'];
    const options = [
      { value: '', label: translate('— nessuno (eseguito altrove) —') },
      ...base.map((k) => ({ value: k, label: k })),
    ];
    // preserva un kind già impostato ma non tra quelli registrati
    const current = getValue();
    if (current && !options.some((o) => o.value === current)) {
      options.push({ value: current, label: `${current} (esterno)` });
    }
    return options;
  };
  return SelectEntry({
    element, id, label: translate('Gestito da (kind)'),
    description: translate('Chi esegue il task (handler registrato)'),
    getValue, setValue, getOptions,
  });
}

function MicroserviceEntry(props: any) {
  const { element, id } = props;
  const modeling = useService('modeling');
  const translate = useService('translate');
  const getValue = () => getBusinessObject(element).msoptions || '';
  const setValue = (value: string) =>
    modeling.updateProperties(element, { msoptions: value || undefined });
  const getOptions = () => [
    { value: '', label: translate('— nessuno —') },
    ...getMicroservicesFromRegistry().map((ms) => ({
      value: `${ms.system}/${ms.component}`,
      label: `${ms.name || ms.component} (${ms.system})`,
    })),
  ];
  return SelectEntry({
    element, id, label: translate('Microservizio'),
    description: translate('Servizio invocato dal task'),
    getValue, setValue, getOptions,
  });
}

// ================================ gruppo Form ================================
// CRUD dei camunda:formField (scenario C): l'handler "form" a runtime genera un
// dialog da questi campi. Un solo camunda:FormData in extensionElements.values;
// i field vivono dentro FormData.fields.

const FORM_FIELD_TYPES = ['string', 'long', 'boolean', 'date'];

function getFormData(element: any): any {
  return getValues(getExtensionElements(element)).find(
    (v: any) => v.$type === 'camunda:FormData',
  );
}

function getFormFields(element: any): any[] {
  const fd = getFormData(element);
  return fd ? fd.get('fields') || [] : [];
}

/** id `field_N` che NON collide con quelli esistenti (dopo remove+add). */
function nextFieldId(fields: any[]): string {
  const ids = new Set(fields.map((f: any) => f.id).filter(Boolean));
  let n = fields.length + 1;
  while (ids.has(`field_${n}`)) n++;
  return `field_${n}`;
}

function formGroup(element: any, injector: any, translate: any) {
  const fields = getFormFields(element);
  return {
    id: 'form',
    label: translate('Form'),
    component: ListGroup,
    element,
    items: fields.map((field: any, index: number) => {
      const itemId = `formfield-${index}`;
      return {
        id: itemId,
        label: field.id || `${translate('campo')} ${index + 1}`,
        entries: [
          { id: `${itemId}-id`, element, field, component: FormFieldIdEntry, isEdited: isTextFieldEntryEdited },
          { id: `${itemId}-label`, element, field, component: FormFieldLabelEntry, isEdited: isTextFieldEntryEdited },
          { id: `${itemId}-type`, element, field, component: FormFieldTypeEntry, isEdited: isSelectEntryEdited },
          { id: `${itemId}-default`, element, field, component: FormFieldDefaultEntry, isEdited: isTextFieldEntryEdited },
        ],
        remove: removeFormField(injector, element, field),
      };
    }),
    add: addFormField(injector, element),
  };
}

/** Entry generica: input di testo su una proprietà del formField. */
function fieldTextEntry(props: any, opts: { label: string; prop: string }) {
  const { element, id, field } = props;
  const modeling = useService('modeling');
  const translate = useService('translate');
  const current = (field[opts.prop] as string) || '';
  const commit = (e: any) => {
    const value = String(e.target.value || '').trim();
    modeling.updateModdleProperties(element, field, { [opts.prop]: value || undefined });
  };
  return html`<div class="bio-properties-panel-entry" data-entry-id=${id}>
    <div class="bio-properties-panel-label">${translate(opts.label)}</div>
    <input
      class="bio-properties-panel-input"
      type="text"
      value=${current}
      onchange=${commit}
    />
  </div>`;
}

function FormFieldIdEntry(props: any) {
  return fieldTextEntry(props, { label: 'ID campo', prop: 'id' });
}

function FormFieldLabelEntry(props: any) {
  return fieldTextEntry(props, { label: 'Etichetta', prop: 'label' });
}

function FormFieldDefaultEntry(props: any) {
  return fieldTextEntry(props, { label: 'Valore di default', prop: 'defaultValue' });
}

function FormFieldTypeEntry(props: any) {
  const { element, id, field } = props;
  const modeling = useService('modeling');
  const translate = useService('translate');
  const getValue = () => field.type || 'string';
  const setValue = (value: string) =>
    modeling.updateModdleProperties(element, field, { type: value || undefined });
  const getOptions = () => {
    const options = FORM_FIELD_TYPES.map((t) => ({ value: t, label: t }));
    const current = getValue();
    if (current && !FORM_FIELD_TYPES.includes(current)) {
      options.push({ value: current, label: `${current} (esterno)` });
    }
    return options;
  };
  return SelectEntry({ element, id, label: translate('Tipo'), getValue, setValue, getOptions });
}

function addFormField(injector: any, element: any) {
  return (event?: any) => {
    event?.stopPropagation?.();
    const moddle = injector.get('moddle');
    const modeling = injector.get('modeling');
    let fd = getFormData(element);
    if (!fd) {
      fd = moddle.create('camunda:FormData', { fields: [] });
      // commitValues crea le extensionElements se assenti e imposta i $parent.
      commitValues(injector, element, [...getValues(getExtensionElements(element)), fd]);
      fd = getFormData(element);
    }
    const field = moddle.create('camunda:FormField', {
      id: nextFieldId(getFormFields(element)),
      type: 'string',
    });
    field.$parent = fd;
    modeling.updateModdleProperties(element, fd, { fields: [...fd.get('fields'), field] });
  };
}

function removeFormField(injector: any, element: any, field: any) {
  return (event?: any) => {
    event?.stopPropagation?.();
    const modeling = injector.get('modeling');
    const fd = getFormData(element);
    if (!fd) return;
    const rest = fd.get('fields').filter((f: any) => f !== field);
    modeling.updateModdleProperties(element, fd, { fields: rest });
  };
}

// ============================== gruppo Listener ==============================

function listenersGroup(element: any, injector: any, translate: any) {
  const listeners = getListenerObjects(element);
  return {
    id: 'listeners',
    label: translate('Listener'),
    component: ListGroup,
    element,
    items: listeners.map((listener: any, index: number) => {
      const itemId = `listener-${index}`;
      const typeLabel = (listener.$type || '').split(':')[1] || 'Listener';
      const classLabel = listener.class
        ? listener.class.split('.').slice(-1)[0]
        : '—';
      return {
        id: itemId,
        label: `${typeLabel} · ${classLabel}`,
        entries: [
          { id: `${itemId}-event`, element, listener, component: ListenerEventEntry, isEdited: isSelectEntryEdited },
          { id: `${itemId}-class`, element, listener, component: ListenerClassEntry, isEdited: isSelectEntryEdited },
        ],
        remove: removeListener(injector, element, listener),
      };
    }),
    add: addListener(injector, element),
  };
}

function ListenerEventEntry(props: any) {
  const { element, id, listener } = props;
  const modeling = useService('modeling');
  const translate = useService('translate');
  const getValue = () => listener.event || '';
  const setValue = (value: string) =>
    modeling.updateModdleProperties(element, listener, { event: value });
  const getOptions = () => {
    const events =
      listener.$type === 'camunda:ExecutionListener'
        ? EXECUTION_EVENTS
        : TASK_EVENTS;
    return events.map((e) => ({ value: e, label: e }));
  };
  return SelectEntry({ element, id, label: translate('Evento'), getValue, setValue, getOptions });
}

function ListenerClassEntry(props: any) {
  const { element, id, listener } = props;
  const modeling = useService('modeling');
  const translate = useService('translate');
  const getValue = () => listener.class || '';
  const setValue = (value: string) =>
    modeling.updateModdleProperties(element, listener, { class: value || undefined });
  const getOptions = () => {
    const registry = getListenersFromRegistry();
    const options = [
      { value: '', label: translate('— seleziona —') },
      ...registry.map((l) => ({
        value: l.className || l.name,
        label: l.name || l.className || '',
      })),
    ];
    // mantiene visibile una classe già impostata ma non presente nel registry
    const current = getValue();
    if (current && !options.some((o) => o.value === current)) {
      options.push({ value: current, label: current.split('.').slice(-1)[0] });
    }
    return options;
  };
  return SelectEntry({ element, id, label: translate('Classe (listener)'), getValue, setValue, getOptions });
}

// ================================= helpers ==================================

function getExtensionElements(element: any): any {
  return getBusinessObject(element).extensionElements;
}

function getValues(ee: any): any[] {
  return ee ? ee.get('values') : [];
}

function getListenerObjects(element: any): any[] {
  return getValues(getExtensionElements(element)).filter(
    (v: any) =>
      v.$type === 'camunda:TaskListener' ||
      v.$type === 'camunda:ExecutionListener',
  );
}

function hasNotification(ee: any): boolean {
  return getValues(ee).some(
    (v: any) =>
      v.$type === 'camunda:TaskListener' && v.class === NOTIFICATION_CLASS,
  );
}

function setNotification(moddle: any, element: any, value: boolean): any {
  const businessObject = getBusinessObject(element);
  let ee = businessObject.extensionElements;
  if (!ee) {
    ee = moddle.create('bpmn:ExtensionElements', { values: [] });
    ee.$parent = businessObject;
  }
  const values = ee.get('values');
  if (value) {
    if (!hasNotification(ee)) {
      const listener = moddle.create('camunda:TaskListener', {
        event: 'create',
        class: NOTIFICATION_CLASS,
      });
      listener.$parent = ee;
      values.push(listener);
    }
  } else {
    const idx = values.findIndex(
      (v: any) =>
        v.$type === 'camunda:TaskListener' && v.class === NOTIFICATION_CLASS,
    );
    if (idx !== -1) values.splice(idx, 1);
  }
  return ee;
}

/** Imposta la lista completa dei values nelle extensionElements (crea ee se assente). */
function commitValues(injector: any, element: any, values: any[]): void {
  const modeling = injector.get('modeling');
  const moddle = injector.get('moddle');
  const businessObject = getBusinessObject(element);
  let ee = businessObject.extensionElements;
  if (!ee) {
    ee = moddle.create('bpmn:ExtensionElements', { values });
    ee.$parent = businessObject;
    values.forEach((v) => (v.$parent = ee));
    modeling.updateProperties(element, { extensionElements: ee });
  } else {
    values.forEach((v) => {
      if (!v.$parent) v.$parent = ee;
    });
    modeling.updateModdleProperties(element, ee, { values });
  }
}

function addListener(injector: any, element: any) {
  return (event?: any) => {
    event?.stopPropagation?.();
    const moddle = injector.get('moddle');
    const listener = moddle.create('camunda:TaskListener', {
      event: 'create',
      class: '',
    });
    const current = getValues(getExtensionElements(element));
    commitValues(injector, element, [...current, listener]);
  };
}

function removeListener(injector: any, element: any, listener: any) {
  return (event?: any) => {
    event?.stopPropagation?.();
    const current = getValues(getExtensionElements(element));
    commitValues(
      injector,
      element,
      current.filter((v: any) => v !== listener),
    );
  };
}
