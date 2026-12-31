import { reset } from "../reset";
export default () => reset(process.env.TEST_DATABASE_URL!);
