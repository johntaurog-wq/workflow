/**
 * Provider di context pad custom (porting di CustomContextPad).
 * Aggiunge la voce "Aggiungi User Task" al menu contestuale degli elementi.
 * API `getContextPadEntries` invariata tra bpmn-js 8 e 18.
 */
export default class CustomContextPad {
  static $inject = [
    'bpmnFactory',
    'config',
    'contextPad',
    'create',
    'elementFactory',
    'injector',
    'translate',
  ];

  private autoPlace: any;

  constructor(
    private bpmnFactory: any,
    config: any,
    contextPad: any,
    private create: any,
    private elementFactory: any,
    injector: any,
    private translate: any,
  ) {
    if (config.autoPlace !== false) {
      this.autoPlace = injector.get('autoPlace', false);
    }
    contextPad.registerProvider(this);
  }

  getContextPadEntries(element: any): Record<string, unknown> {
    const { autoPlace, bpmnFactory, create, elementFactory, translate } = this;

    const newUserTaskShape = () => {
      const businessObject = bpmnFactory.create('bpmn:UserTask');
      return elementFactory.createShape({
        type: 'bpmn:UserTask',
        businessObject,
      });
    };

    const appendStart = () => (event: any, el: any) => {
      create.start(event, newUserTaskShape(), el);
    };

    const append = () => (event: any, el: any) => {
      if (autoPlace) {
        autoPlace.append(el, newUserTaskShape());
      } else {
        appendStart()(event, el);
      }
    };

    if (element.type === 'bpmn:SequenceFlow') {
      return {};
    }

    return {
      'append.user-task': {
        group: 'model',
        className: 'bpmn-icon-user-task',
        title: translate('Aggiungi User Task'),
        action: {
          click: append(),
          dragstart: appendStart(),
        },
      },
    };
  }
}
