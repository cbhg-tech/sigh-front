import {
  createContext,
  type ReactNode,
  type Ref,
  useCallback,
  useContext,
  useImperativeHandle,
  useState,
} from 'react';
import type { IError } from '../../types/Error';
import { createFields, readValue } from './fields';

export interface FormHandles {
  setErrors(errors: IError): void;
  setFieldValue(name: string, value: string): void;
  setData(data: object): void;
}

interface FormProps<T> {
  ref: Ref<FormHandles>;
  initialData?: object;
  onSubmit(data: T): void;
  className?: string;
  children: ReactNode;
}

const FormContext = createContext<{
  fields: ReturnType<typeof createFields>;
  initialData?: object;
  errors: IError;
} | null>(null);

export function Form<T>({
  ref,
  initialData,
  onSubmit,
  className,
  children,
}: FormProps<T>) {
  const [fields] = useState(createFields);
  const [errors, setErrors] = useState<IError>({});
  useImperativeHandle(
    ref,
    () => ({
      setErrors,
      setFieldValue: fields.setFieldValue,
      setData: fields.setData,
    }),
    [fields],
  );

  return (
    <FormContext value={{ fields, initialData, errors }}>
      <form
        className={className}
        onSubmit={event => {
          event.preventDefault();
          onSubmit(fields.getData() as T);
        }}
      >
        {children}
      </form>
    </FormContext>
  );
}

export function useField(name: string) {
  const context = useContext(FormContext);
  const fields = context?.fields;
  const inputRef = useCallback(
    (
      element:
        | HTMLInputElement
        | HTMLTextAreaElement
        | HTMLSelectElement
        | null,
    ) => {
      if (element) return fields?.register(name, element);
    },
    [fields, name],
  );
  if (!context) throw new Error('Form fields must be rendered inside Form');
  return {
    inputRef,
    defaultValue: readValue(context.initialData, name),
    error: context.errors[name],
  };
}
