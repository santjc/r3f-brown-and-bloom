import { Wrapper } from "@/components/layout/wrapper"
import { Workbench } from "@/components/brownbloom/workbench"

export default function Home() {
  return (
    <Wrapper theme="dark" headerTitle={null} showFooter={false}>
      <Workbench />
    </Wrapper>
  )
}
