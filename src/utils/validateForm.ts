import * as Yup from 'yup';

export async function validateForm(
  data: unknown,
  schema: unknown,
): Promise<void> {
  // @ts-expect-error
  const schemaToValidate = Yup.object().shape(schema);

  await schemaToValidate.validate(data, {
    abortEarly: false,
  });
}
