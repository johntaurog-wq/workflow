/**
 * Provider di palette custom (porting di CustomPalette del bpmnCustomModule).
 * Aggiunge una voce per creare rapidamente uno User Task.
 * API `getPaletteEntries` invariata tra bpmn-js 8 e 18.
 */
export default class CustomPalette {
  static $inject = [
    'bpmnFactory',
    'create',
    'elementFactory',
    'palette',
    'translate',
  ];

  constructor(
    private bpmnFactory: any,
    private create: any,
    private elementFactory: any,
    palette: any,
    private translate: any,
  ) {
    palette.registerProvider(this);
  }

  getPaletteEntries(): Record<string, unknown> {
    const { bpmnFactory, create, elementFactory, translate } = this;

    const createTask = () => (event: any) => {
      const businessObject = bpmnFactory.create('bpmn:UserTask');
      const shape = elementFactory.createShape({
        type: 'bpmn:UserTask',
        businessObject,
      });
      create.start(event, shape);
    };

    return {
      'create.user-task': {
        group: 'activity',
        className: 'bpmn-icon-user-task',
        title: translate('Crea User Task'),
        action: {
          dragstart: createTask(),
          click: createTask(),
        },
      },
    };
  }
}
