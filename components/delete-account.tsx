import { deleteAccount } from "@/app/actions/account";
import { ActionForm } from "./action-form";
export const DeleteAccount = () => <ActionForm action={deleteAccount} submit="Delete my account" pending="Deleting…" button="link"
  confirm="Delete your account? This can’t be undone. Notes you wrote stay in the circle without your name." />;
