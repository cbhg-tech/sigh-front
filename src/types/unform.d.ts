import '@unform/core';

// Unform's generated Pick still references props removed from React 18 form types.
declare module '@unform/core' {
  interface FormProps {
    placeholder?: string;
    onPointerEnterCapture?: React.PointerEventHandler<HTMLFormElement>;
    onPointerLeaveCapture?: React.PointerEventHandler<HTMLFormElement>;
  }
}
