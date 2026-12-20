type Field = { value: string };

export function readValue(data: object | undefined, name: string) {
  let value: unknown = data;
  for (const key of name.split('.')) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key))
      return;
    value = Reflect.get(value, key);
  }
  return value == null ? undefined : String(value);
}

export function createFields() {
  const fields = new Map<string, Field>();

  function register(name: string, field: Field) {
    fields.set(name, field);
    return () => {
      if (fields.get(name) === field) fields.delete(name);
    };
  }

  function setFieldValue(name: string, value: string) {
    const field = fields.get(name);
    if (field) field.value = value;
  }

  function setData(data: object) {
    for (const [name, field] of fields) {
      const value = readValue(data, name);
      if (value !== undefined) field.value = value;
    }
  }

  function getData() {
    const data: Record<string, unknown> = Object.create(null);
    for (const [name, field] of fields) {
      const keys = name.split('.');
      const last = keys.pop();
      if (!last) continue;
      let parent = data;
      for (const key of keys) {
        parent[key] ??= Object.create(null);
        parent = parent[key] as Record<string, unknown>;
      }
      parent[last] = field.value;
    }
    return data;
  }

  return { register, setFieldValue, setData, getData };
}
